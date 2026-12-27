package com.suixinji.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 桌面小部件:4×1 快捷条 */
public class SxjBarWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        WidgetKit.update(ctx, mgr, ids, WidgetKit.BAR);
    }
}
