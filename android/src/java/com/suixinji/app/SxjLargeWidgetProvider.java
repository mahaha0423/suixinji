package com.suixinji.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 桌面小部件:4×4 月度总览 */
public class SxjLargeWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        WidgetKit.update(ctx, mgr, ids, WidgetKit.LARGE);
    }
}
