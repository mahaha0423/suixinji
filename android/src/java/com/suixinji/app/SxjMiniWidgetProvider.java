package com.suixinji.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 桌面小部件:2×2 今日速记 */
public class SxjMiniWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        WidgetKit.update(ctx, mgr, ids, WidgetKit.MINI);
    }
}
