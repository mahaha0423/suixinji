package com.suixinji.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 桌面小部件:4×2 本月消费构成 */
public class SxjWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        WidgetKit.update(ctx, mgr, ids, WidgetKit.COMPOSE);
    }
}
