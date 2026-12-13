package com.zenride.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

/** Active vehicle at a glance: odometer, oil change and mileage, plus a quick "log fuel" button. */
public class ZenRideWidget extends AppWidgetProvider {

    private static final String PREFS = "zenride_widget";

    static void save(Context context, String title, String odometer, String line1, String line2, String action) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("title", title)
                .putString("odometer", odometer)
                .putString("line1", line1)
                .putString("line2", line2)
                .putString("action", action)
                .apply();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, ZenRideWidget.class));
        for (int id : ids) render(context, manager, id);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) render(context, manager, id);
    }

    private static void render(Context context, AppWidgetManager manager, int id) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_zenride);
        views.setTextViewText(R.id.widget_title, p.getString("title", context.getString(R.string.app_name)));
        views.setTextViewText(R.id.widget_odometer, p.getString("odometer", context.getString(R.string.widget_empty)));
        setOptional(views, R.id.widget_line1, p.getString("line1", ""));
        setOptional(views, R.id.widget_line2, p.getString("line2", ""));
        views.setTextViewText(R.id.widget_action, p.getString("action", "+ Fuel"));
        views.setOnClickPendingIntent(R.id.widget_root, open(context, null, 0));
        views.setOnClickPendingIntent(R.id.widget_action, open(context, "zenride://fuel/new", 1));
        manager.updateAppWidget(id, views);
    }

    private static void setOptional(RemoteViews views, int viewId, String text) {
        views.setTextViewText(viewId, text);
        views.setViewVisibility(viewId, text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static PendingIntent open(Context context, String url, int requestCode) {
        Intent intent = url == null
                ? new Intent(context, MainActivity.class)
                : new Intent(Intent.ACTION_VIEW, Uri.parse(url), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
