package com.suixinji.app;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private WebView webView;
    private static MainActivity instance;
    public static volatile boolean foreground = false;
    private String pendingOpen;
    /* 打包前修复批:文件桥——SAF 文件选择(导入 CSV/JSON + 图片识别) + 系统保存对话框(导出);L3 收紧不回退 */
    private ValueCallback<Uri[]> fileCb;
    private String pendName, pendMime, pendB64;
    private static final int RC_PICK = 4101, RC_SAVE = 4102;

    private static String readOpenExtra(Intent i) {
        if (i == null) return null;
        if (i.getBooleanExtra("open_settings", false)) return "settings";
        if (i.getBooleanExtra("open_add", false)) return "add";
        String q = i.getStringExtra("quick_save");
        if (q != null && !q.isEmpty()) return "quick_save:" + q;
        q = i.getStringExtra("quick_fill");
        if (q != null && !q.isEmpty()) return "quick_fill:" + q;
        // A1:状态卡动作直达——查看/修改→该笔编辑态;撤销记入→事件级删除链
        long ets = i.getLongExtra("edit_det_ts", 0);
        if (ets != 0) return "edit:" + ets;
        long uts = i.getLongExtra("undo_det_ts", 0);
        if (uts != 0) return "undo:" + uts;
        return null;
    }

    private void routeOpen(String what) {
        if (webView == null || what == null) return;
        if ("settings".equals(what)) {
            webView.evaluateJavascript("try{setMaskShow(true)}catch(e){}", null);
        } else if ("add".equals(what)) {
            webView.evaluateJavascript("try{formShow(true)}catch(e){}", null);
        } else if (what.startsWith("quick_save:")) {
            // L4:外部可拉起入口降级为仅预填——quick_save 不再直接入账,由用户核对后保存
            final String json = org.json.JSONObject.quote(what.substring("quick_save:".length()));
            webView.evaluateJavascript("try{window.quickFillPay&&quickFillPay(JSON.parse(" + json + "))}catch(e){}", null);
        } else if (what.startsWith("quick_fill:")) {
            final String json = org.json.JSONObject.quote(what.substring("quick_fill:".length()));
            webView.evaluateJavascript("try{window.quickFillPay&&quickFillPay(JSON.parse(" + json + "))}catch(e){}", null);
        } else if (what.startsWith("edit:")) {
            // A1-1:直达该笔编辑态(保存走 A3 联动)
            webView.evaluateJavascript("try{window.openDetEdit&&openDetEdit(" + what.substring(5) + ")}catch(e){}", null);
        } else if (what.startsWith("undo:")) {
            // A1-2:撤销记入=事件级,复用 web A3 删除链(全额回滚+5 秒撤销+结构保真)
            webView.evaluateJavascript("try{window.undoDet&&undoDet(" + what.substring(5) + ")}catch(e){}", null);
        }
    }

    public static MainActivity getInstance() { return instance; }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        instance = this;
        SxjLog.d(this, "app", "应用启动");
        webView = new WebView(this);
        setContentView(webView);
        applyBarTheme(getSharedPreferences("sxj_theme", MODE_PRIVATE).getBoolean("dark", false));

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // L3:收紧 WebView 文件/内容访问——页面是 assets 自包含单文件,无 file/content 子资源,无需要此面
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (pendingOpen != null) {
                    String what = pendingOpen;
                    pendingOpen = null;
                    routeOpen(what);
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    String[] types = mimeTypesOf(params);
                    if (types != null) i.putExtra(Intent.EXTRA_MIME_TYPES, types);
                    startActivityForResult(i, RC_PICK);
                    return true;
                } catch (Throwable t) {
                    if (fileCb != null) { fileCb.onReceiveValue(null); fileCb = null; }
                    return false;
                }
            }
        });
        webView.addJavascriptInterface(new Bridge(), "Android");
        pendingOpen = readOpenExtra(getIntent());
        webView.loadUrl("file:///android_asset/index.html");

        // L2:权限按需申请——短信(openSmsPermission)/壁纸(openWallpaperPermission)/通知(openNotiAppSettings)
        // 均在功能触发入口申请,启动不再连环弹窗;设置页保留状态与引导按钮
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        routeOpen(readOpenExtra(intent));
    }

    @Override
    protected void onResume() {
        super.onResume();
        foreground = true;
        // 回前台钩子:网页侧 window.onAppResume 补拉待入账队列(10 秒自动记账的兜底落库)
        if (webView != null) {
            webView.evaluateJavascript("try{window.onAppResume&&window.onAppResume()}catch(e){}", null);
        }
    }

    @Override
    protected void onPause() {
        foreground = false;
        super.onPause();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 1001) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            Toast.makeText(this, ok ? "短信权限已开启,银行短信将自动记账"
                : "未授予短信权限,银行短信不会自动记账", Toast.LENGTH_LONG).show();
        }
        if (requestCode == 1002) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            Toast.makeText(this, ok ? "壁纸取色已开启,小部件背景将跟随壁纸"
                : "未授予壁纸权限,小部件保持默认配色", Toast.LENGTH_LONG).show();
            if (ok) WidgetKit.updateAll(getApplicationContext());
        }
        if (requestCode == 1003) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            Toast.makeText(this, ok ? "通知权限已开启,识别结果会发到通知栏快速记账"
                : "未授予通知权限,识别结果只在打开应用时提示", Toast.LENGTH_LONG).show();
        }
    }

    /** 同步系统状态栏/导航条:深浅两套配色 + 图标明暗翻转,并记住选择 */
    private void applyBarTheme(final boolean dark) {
        try {
            getSharedPreferences("sxj_theme", MODE_PRIVATE).edit().putBoolean("dark", dark).apply();
        } catch (Exception ignored) { }
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    getWindow().setStatusBarColor(dark ? 0xFF0E1322 : 0xFFF4F6FC);
                    getWindow().setNavigationBarColor(dark ? 0xFF121828 : 0xFFF7F8FC);
                    int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                             | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    if (Build.VERSION.SDK_INT >= 30) {
                        android.view.WindowInsetsController c = getWindow().getInsetsController();
                        int light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                  | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        if (c != null) c.setSystemBarsAppearance(dark ? 0 : light, light);
                    } else {
                        int flags = getWindow().getDecorView().getSystemUiVisibility();
                        getWindow().getDecorView().setSystemUiVisibility(dark ? (flags & ~mask) : (flags | mask));
                    }
                } catch (Exception ignored) { }
            }
        });
    }

    /** 决策落库后唤醒网页立即补拉待入账队列 */
    public void pullNow() {
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                webView.evaluateJavascript("try{window.onAppResume&&window.onAppResume()}catch(e){}", null);
            }
        });
    }

    /** P3:同单后到升级——原记录升级资金侧归属+补来源链 */
    public void pushMergeUpgrade(final String json) {
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                webView.evaluateJavascript(
                    "try{window.mergeUpgrade&&mergeUpgrade(JSON.parse("
                        + org.json.JSONObject.quote(json) + "))}catch(e){}", null);
            }
        });
    }

    /** 快速记账决策「记账」:直接把识别结果入账 */
    public void pushQuickSave(final String json) {
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                webView.evaluateJavascript(
                    "try{window.quickSavePay&&quickSavePay(JSON.parse("
                        + org.json.JSONObject.quote(json) + "))}catch(e){}", null);
            }
        });
    }

    @Override
    public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        /* 返回手势优先关掉最上层弹层/二级界面(网页 __sxjBack),无层可关时才退出 */
        webView.evaluateJavascript(
            "(function(){try{return window.__sxjBack ? !!window.__sxjBack() : false}catch(e){return false}})()",
            new android.webkit.ValueCallback<String>() {
                @Override public void onReceiveValue(String value) {
                    if (!"true".equals(value)) exitByBack();
                }
            });
    }

    private void exitByBack() {
        super.onBackPressed();
    }

    private static String[] mimeTypesOf(WebChromeClient.FileChooserParams params) {
        try {
            String[] acc = params != null ? params.getAcceptTypes() : null;
            if (acc == null || acc.length == 0) return null;
            java.util.List<String> out = new java.util.ArrayList<>();
            for (String a : acc) {
                if (a == null || a.trim().isEmpty()) continue;
                a = a.trim().toLowerCase();
                if (a.startsWith(".")) {
                    if (a.equals(".csv")) out.add("text/csv");
                    else if (a.equals(".json")) out.add("application/json");
                    else if (a.equals(".txt")) out.add("text/plain");
                    else if (a.equals(".png")) out.add("image/png");
                    else if (a.equals(".jpg") || a.equals(".jpeg")) out.add("image/jpeg");
                    else if (a.equals(".webp")) out.add("image/webp");
                } else if (a.contains("/")) out.add(a);
            }
            return out.isEmpty() ? null : out.toArray(new String[0]);
        } catch (Throwable t) { return null; }
    }

    private String displayNameOf(Uri u) {
        try (Cursor c = getContentResolver().query(u, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return c.getString(idx);
            }
        } catch (Throwable ignored) { }
        return u.getLastPathSegment();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RC_PICK) {
            ValueCallback<Uri[]> cb = fileCb;
            fileCb = null;
            if (cb == null) return;
            Uri[] r = (resultCode == RESULT_OK && data != null && data.getData() != null)
                ? new Uri[]{ data.getData() } : null;
            cb.onReceiveValue(r);
            return;
        }
        if (requestCode == RC_SAVE) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                Toast.makeText(this, "已取消保存", Toast.LENGTH_SHORT).show();
                pendName = null; pendMime = null; pendB64 = null;
                return;
            }
            Uri u = data.getData();
            try (OutputStream os = getContentResolver().openOutputStream(u)) {
                if (os == null) throw new IllegalStateException("无法打开目标文件");
                os.write(Base64.decode(pendB64, Base64.DEFAULT));
                Toast.makeText(this, "已保存到:" + displayNameOf(u), Toast.LENGTH_LONG).show();
            } catch (Throwable t) {
                Toast.makeText(this, "保存失败:" + t.getMessage(), Toast.LENGTH_LONG).show();
            }
            pendName = null; pendMime = null; pendB64 = null;
        }
    }

    @Override
    protected void onDestroy() {
        instance = null;
        super.onDestroy();
    }

    public class Bridge {
        @JavascriptInterface
        public boolean isNotificationEnabled() { return PayNotificationListener.isBound; }

        /** 打包前修复批:导出文件——系统保存对话框(ACTION_CREATE_DOCUMENT),成功/失败都 toast 反馈,不再静默 */
        @JavascriptInterface
        public void saveFile(String name, String mime, String b64) {
            pendName = name != null ? name : "随心记导出";
            pendMime = mime != null && !mime.isEmpty() ? mime : "application/octet-stream";
            pendB64 = b64 != null ? b64 : "";
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType(pendMime);
                        i.putExtra(Intent.EXTRA_TITLE, pendName);
                        startActivityForResult(i, RC_SAVE);
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "导出失败:" + t.getMessage(), Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        /** 网页主题切换 → 同步状态栏/导航条配色与图标明暗 */
        @JavascriptInterface
        public void setBarTheme(boolean dark) {
            applyBarTheme(dark);
        }

        /** 网页主题色同步 → 悬浮弹窗跟随主题色 */
        @JavascriptInterface
        public void setThemeColor(String hex) {
            try {
                if (hex != null && hex.matches("#[0-9a-fA-F]{3,8}")) {
                    getSharedPreferences("sxj_ui", MODE_PRIVATE).edit().putString("theme", hex).apply();
                }
            } catch (Exception ignored) { }
        }

        /** B 批:网页账户清单镜像(悬浮窗账户 chip/展开清单数据源;方案 §五 5.1) */
        @JavascriptInterface
        public void syncAccounts(String json) {
            try {
                getSharedPreferences("sxj_accts", MODE_PRIVATE)
                    .edit().putString("list", String.valueOf(json)).apply();
            } catch (Exception ignored) { }
        }

        /** 3b-1 C:账户习惯镜像(web pushAccounts 尾随推送 {merchant:{a,t}} cap200;QuickActionService rung③ 数据源) */
        @JavascriptInterface
        public void syncAcctHabits(String json) {
            try {
                getSharedPreferences("sxj_accts", MODE_PRIVATE)
                    .edit().putString("habits", String.valueOf(json)).apply();
            } catch (Exception ignored) { }
        }

        /** 操作逻辑批②:类型/分类记忆/关键词镜像(web pushCats 推送 {types,kw,habits};悬浮窗类型 chip 预选数据源) */
        @JavascriptInterface
        public void syncCats(String json) {
            try {
                getSharedPreferences("sxj_cats", MODE_PRIVATE)
                    .edit().putString("blob", String.valueOf(json)).apply();
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
            catch (Exception e) { toast("无法打开通知访问设置"); }
        }

        @JavascriptInterface
        public void toast(String msg) {
            Toast.makeText(MainActivity.this, String.valueOf(msg), Toast.LENGTH_SHORT).show();
        }

        /** 网页把当日/当月支出、预算与消费构成推给桌面小部件 */
        @JavascriptInterface
        public void updateWidget(String today, String month, String budget, String cats, String theme) {
            try {
                SharedPreferences sp = getSharedPreferences("sxj_widget", MODE_PRIVATE);
                sp.edit()
                    .putString("today", String.valueOf(today))
                    .putString("month", String.valueOf(month))
                    .putString("budget", String.valueOf(budget))
                    .putString("cats", String.valueOf(cats))
                    .putString("theme", String.valueOf(theme))
                    .apply();
                WidgetKit.updateAll(getApplicationContext());
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public boolean isSmsEnabled() {
            return checkSelfPermission(android.Manifest.permission.RECEIVE_SMS)
                == PackageManager.PERMISSION_GRANTED;
        }

        /** 壁纸取色权限(读取壁纸图片,仅用于小部件调色) */
        @JavascriptInterface
        public boolean isWallpaperEnabled() {
            if (Build.VERSION.SDK_INT >= 33) {
                return checkSelfPermission(android.Manifest.permission.READ_MEDIA_IMAGES)
                    == PackageManager.PERMISSION_GRANTED;
            }
            return checkSelfPermission(android.Manifest.permission.READ_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void openWallpaperPermission() {
            if (!isWallpaperEnabled()) {
                String p = Build.VERSION.SDK_INT >= 33
                    ? android.Manifest.permission.READ_MEDIA_IMAGES
                    : android.Manifest.permission.READ_EXTERNAL_STORAGE;
                requestPermissions(new String[]{ p }, 1002);
            }
        }

        @JavascriptInterface
        public void openSmsPermission() {
            if (!isSmsEnabled()) {
                requestPermissions(new String[]{ android.Manifest.permission.RECEIVE_SMS }, 1001);
            }
        }

        /** 每日记账提醒:网页保存配置 {daily,time,warn},原生负责定时通知 */
        @JavascriptInterface
        public void setReminder(String json) {
            try {
                getSharedPreferences("sxj_remind", MODE_PRIVATE)
                    .edit().putString("cfg", String.valueOf(json)).apply();
                ReminderReceiver.schedule(getApplicationContext());
            } catch (Exception ignored) { }
        }

        /** 网页推来的预算摘要,随每日提醒一起通知 */
        @JavascriptInterface
        public void updateReminderInfo(String text) {
            try {
                getSharedPreferences("sxj_remind", MODE_PRIVATE)
                    .edit().putString("info", String.valueOf(text)).apply();
            } catch (Exception ignored) { }
        }

        /** 系统通知权限(记账提醒/识别通知),Android 13+ 需显式授权 */
        @JavascriptInterface
        public boolean isNotiPermEnabled() {
            if (Build.VERSION.SDK_INT < 33) return true;
            return checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }

        /** 去系统设置开启/查看通知权限 */
        /** P3:同单合并组日志(识别日志「分开记账」用) */
        @JavascriptInterface
        public String getMergeGroups() {
            return PayStore.getMergeGroups(getApplicationContext());
        }

        /** P3:分开记账——被抑制侧补记独立一笔 */
        @JavascriptInterface
        public boolean separateMerge(String id) {
            return PayStore.separateMerge(getApplicationContext(), id);
        }

        /** A1:补记笔被撤销/删除后重开「分开记账」(可重补) */
        @JavascriptInterface
        public void reopenMerge(long detTs) {
            PayStore.reopenMerge(getApplicationContext(), detTs);
        }

        @JavascriptInterface
        public void openNotiAppSettings() {
            // L2:通知权限按需申请——点设置页按钮时弹系统授权,替代启动连环申请
            if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{ android.Manifest.permission.POST_NOTIFICATIONS }, 1003);
            }
            try {
                Intent i;
                if (Build.VERSION.SDK_INT >= 26) {
                    i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                } else {
                    i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:" + getPackageName()));
                }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public String getPays() {
            try {
                return PayStore.getPending(MainActivity.this);
            } catch (Exception e) {
                return "[]";
            }
        }

        /** 待补入队列:后台已决策「记账」的识别,回前台由网页自动入账 */
        @JavascriptInterface
        public String getQueued() {
            try {
                return PayStore.getQueued(MainActivity.this);
            } catch (Exception e) {
                return "[]";
            }
        }

        /** 网页「点开核对填表」认领该笔,取消 10 秒自动记账 */
        @JavascriptInterface
        public void claimPay(double ts) {
            try {
                PayStore.claim(MainActivity.this, (long) ts);
            } catch (Exception ignored) { }
        }

        /** 悬浮窗(显示在其他应用上层)权限 */
        @JavascriptInterface
        public boolean isOverlayEnabled() {
            return Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void openOverlaySettings() {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    android.net.Uri.parse("package:" + getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) { }
        }

        /** 运行日志:反馈问题时复制/分享给开发排查 */
        @JavascriptInterface
        public String getRunLog() {
            try {
                return SxjLog.text(MainActivity.this);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void clearRunLog() {
            try {
                SxjLog.clear(MainActivity.this);
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public boolean copyRunLog() {
            try {
                android.content.ClipboardManager cm =
                    (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm == null) return false;
                cm.setPrimaryClip(android.content.ClipData.newPlainText("随心记运行日志", SxjLog.text(MainActivity.this)));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void shareRunLog() {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, "随心记运行日志\n" + SxjLog.text(MainActivity.this));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(Intent.createChooser(i, "分享运行日志"));
            } catch (Exception e) {
                SxjLog.e(MainActivity.this, "app", "分享日志失败", e);
            }
        }

        /** 识别诊断日志:排查「支付通知没识别到」 */
        @JavascriptInterface
        public String getDetectLog() {
            try {
                return PayStore.getDetectLog(MainActivity.this);
            } catch (Exception e) {
                return "[]";
            }
        }

        @JavascriptInterface
        public void clearDetectLog() {
            try {
                PayStore.clearDetectLog(MainActivity.this);
            } catch (Exception ignored) { }
        }
    }
}
