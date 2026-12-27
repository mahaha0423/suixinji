package com.suixinji.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 10 秒未操作自动记账:统一走 PayStore.decide(同一 ts 幂等),并把通知改为终态「已处理」 */
public class PayActionReceiver extends BroadcastReceiver {
    /** A1-3:抑制侧「分开记账」动作(通知按钮广播,与合并组留痕 id 同源) */
    public static final String ACT_SEP = "com.suixinji.app.action.SEPARATE";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            if (intent == null) return;
            if (ACT_SEP.equals(intent.getAction())) {
                // A1-3:补记被抑制侧独立一笔(幂等),胜出记录不动;撤销后再分开记账仅补被抑制侧
                String id = intent.getStringExtra("merge_id");
                boolean ok = PayStore.separateMerge(ctx.getApplicationContext(), id);
                SxjLog.d(ctx, "action", "分开记账 id=" + id + " 成功=" + ok);
                return;
            }
            if (!DetectNotify.ACT_SAVE.equals(intent.getAction())) return;
            long ts = intent.getLongExtra("ts", 0);
            // ⑤:通知 id 与建卡同源派生(autoReqCode),不信任 intent 旧值,防状态卡双张
            int nid = DetectNotify.autoReqCode(ts);
            String json = intent.getStringExtra("json");
            DetectNotify.cancelAuto(ctx, ts, nid);
            boolean ok = PayStore.decide(ctx.getApplicationContext(), ts, "save", json);
            SxjLog.d(ctx, "action", "10 秒自动记账 ts=" + ts + " 成功=" + ok);
            DetectNotify.showDone(ctx, json, nid, ok ? "已处理" : "未记入");
        } catch (Throwable t) {
            SxjLog.e(ctx, "action", "自动记账处理失败", t);
        }
    }
}
