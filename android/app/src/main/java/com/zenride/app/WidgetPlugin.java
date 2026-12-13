package com.zenride.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Receives the home-screen widget summary from the web app (src/lib/widget.ts). */
@CapacitorPlugin(name = "ZenWidget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        JSObject data = call.getData();
        ZenRideWidget.save(getContext(), data.getString("title", ""), data.getString("odometer", ""),
                data.getString("line1", ""), data.getString("line2", ""), data.getString("action", "+ Fuel"));
        call.resolve();
    }
}
