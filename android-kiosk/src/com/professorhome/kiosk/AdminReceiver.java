package com.professorhome.kiosk;

import android.app.admin.DeviceAdminReceiver;

/** Device admin with only the "force lock" policy: lets the page switch the screen off without root. */
public class AdminReceiver extends DeviceAdminReceiver {}
