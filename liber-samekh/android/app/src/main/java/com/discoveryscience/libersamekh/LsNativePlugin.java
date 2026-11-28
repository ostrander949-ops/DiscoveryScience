package com.discoveryscience.libersamekh;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.*;
import android.location.LocationManager;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.Surface;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import com.google.android.gms.location.*;
import com.google.android.gms.tasks.CancellationTokenSource;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Locale;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Native services for Liber Samekh.
 *  - Compass: ported from Discovery Science's Celestial Above (CelestialCompassPlugin): rotation-vector
 *    sensor with accelerometer+magnetometer fallback, screen-rotation remapping (portrait/landscape),
 *    low-pass smoothing, sensor-accuracy reporting, true north from android.hardware.GeomagneticField.
 *  - Location: fused provider (ported from CelestialLocationPlugin).
 *  - Text-to-speech, voice dictation, keep-screen-on, foreground recording service.
 *  - Secure store: values encrypted with an AES-256-GCM key held in the Android Keystore.
 */
@CapacitorPlugin(name = "LsNative", permissions = {
  @Permission(alias = "location", strings = {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}),
  @Permission(alias = "notifications", strings = {"android.permission.POST_NOTIFICATIONS"})})
public class LsNativePlugin extends Plugin implements SensorEventListener {
  private SensorManager manager; private Sensor rotation, accelerometer, magnetometer;
  private boolean enabled = false, located = false, gravityReady = false, magneticReady = false, hasHeading = false;
  private float declination = 0; private double heading; private int accuracy = 0; private long lastUpdate = 0;
  private final float[] gravity = new float[3], magnetic = new float[3];
  private TextToSpeech tts; private boolean ttsReady = false; private CancellationTokenSource cancellation;

  @Override public void load() {
    manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    rotation = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
    accelerometer = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
    magnetometer = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
    tts = new TextToSpeech(getContext(), s -> ttsReady = s == TextToSpeech.SUCCESS);
  }

  // ---------------- compass ----------------
  private void status(String s) { JSObject r = new JSObject(); r.put("status", s); r.put("reference", located ? "true north" : "magnetic north"); notifyListeners("heading", r); }
  @PluginMethod public void compassSetLocation(PluginCall call) {
    Double lat = call.getDouble("latitude"), lon = call.getDouble("longitude");
    if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) { call.reject("Invalid coordinates"); return; }
    declination = new GeomagneticField(lat.floatValue(), lon.floatValue(), call.getDouble("altitude", 0.0).floatValue(), System.currentTimeMillis()).getDeclination();
    located = true; hasHeading = false; JSObject r = new JSObject(); r.put("declination", declination); call.resolve(r);
  }
  @PluginMethod public void compassStart(PluginCall call) { enabled = true; boolean ok = listen(); JSObject r = new JSObject(); r.put("status", ok ? "Calibrating" : "Sensor unavailable"); call.resolve(r); }
  @PluginMethod public void compassStop(PluginCall call) { enabled = false; manager.unregisterListener(this); call.resolve(); }
  @PluginMethod public void compassCalibrate(PluginCall call) { hasHeading = false; gravityReady = false; magneticReady = false; status("Calibrating · move the phone in a figure-eight"); call.resolve(); }
  private boolean listen() {
    manager.unregisterListener(this); hasHeading = false; gravityReady = false; magneticReady = false; boolean ok = false;
    if (rotation != null) ok = manager.registerListener(this, rotation, SensorManager.SENSOR_DELAY_UI);
    if (!ok && accelerometer != null && magnetometer != null) { rotation = null; ok = manager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI) && manager.registerListener(this, magnetometer, SensorManager.SENSOR_DELAY_UI); }
    status(ok ? "Calibrating" : "Sensor unavailable"); return ok;
  }
  @Override protected void handleOnPause() { if (enabled) manager.unregisterListener(this); }
  @Override protected void handleOnResume() { if (enabled) listen(); }
  @Override protected void handleOnDestroy() { manager.unregisterListener(this); if (tts != null) tts.shutdown(); if (cancellation != null) cancellation.cancel(); }
  @Override public void onAccuracyChanged(Sensor s, int value) { if (s.getType() != Sensor.TYPE_ACCELEROMETER) accuracy = value; }
  @Override public void onSensorChanged(SensorEvent e) {
    int type = e.sensor.getType();
    if (type == Sensor.TYPE_ACCELEROMETER) { for (int i = 0; i < 3; i++) gravity[i] = gravityReady ? .8f * gravity[i] + .2f * e.values[i] : e.values[i]; gravityReady = true; }
    if (type == Sensor.TYPE_MAGNETIC_FIELD) { for (int i = 0; i < 3; i++) magnetic[i] = magneticReady ? .8f * magnetic[i] + .2f * e.values[i] : e.values[i]; magneticReady = true; accuracy = e.accuracy; }
    if (type == Sensor.TYPE_ROTATION_VECTOR) accuracy = e.accuracy;
    if (System.currentTimeMillis() - lastUpdate < 100) return; lastUpdate = System.currentTimeMillis();
    float[] matrix = new float[9], mapped = new float[9], orientation = new float[3];
    if (rotation != null) { if (type != Sensor.TYPE_ROTATION_VECTOR) return; SensorManager.getRotationMatrixFromVector(matrix, e.values); }
    else if (!gravityReady || !magneticReady || !SensorManager.getRotationMatrix(matrix, null, gravity, magnetic)) { status("Calibrating"); return; }
    Activity a = getActivity(); if (a == null) return;
    int screen = a.getWindowManager().getDefaultDisplay().getRotation(), x = SensorManager.AXIS_X, y = SensorManager.AXIS_Y;
    if (screen == Surface.ROTATION_90) { x = SensorManager.AXIS_Y; y = SensorManager.AXIS_MINUS_X; }
    else if (screen == Surface.ROTATION_180) { x = SensorManager.AXIS_MINUS_X; y = SensorManager.AXIS_MINUS_Y; }
    else if (screen == Surface.ROTATION_270) { x = SensorManager.AXIS_MINUS_Y; y = SensorManager.AXIS_X; }
    if (!SensorManager.remapCoordinateSystem(matrix, x, y, mapped)) { status("Calibrating"); return; }
    SensorManager.getOrientation(mapped, orientation);
    if (Math.abs(orientation[1]) > 1.2) { hasHeading = false; status("Hold the phone flatter"); return; }
    double raw = (Math.toDegrees(orientation[0]) + (located ? declination : 0) + 360) % 360;
    heading = hasHeading ? (heading + .18 * ((raw - heading + 540) % 360 - 180) + 360) % 360 : raw; hasHeading = true;
    JSObject r = new JSObject(); r.put("status", accuracy <= SensorManager.SENSOR_STATUS_ACCURACY_LOW ? "Low accuracy · calibrate" : "Compass active");
    r.put("heading", heading); r.put("accuracy", accuracy); r.put("reference", located ? "true north" : "magnetic north"); r.put("declination", located ? declination : null);
    r.put("pitch", Math.toDegrees(orientation[1])); r.put("roll", Math.toDegrees(orientation[2])); r.put("timestamp", System.currentTimeMillis()); notifyListeners("heading", r);
  }

  // ---------------- location ----------------
  private boolean locPermitted() { return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED; }
  @PluginMethod public void location(PluginCall call) { if (!locPermitted()) { requestPermissionForAlias("location", call, "locationPerm"); return; } locate(call); }
  @PermissionCallback private void locationPerm(PluginCall call) { if (locPermitted()) locate(call); else call.reject("Location permission declined · enter coordinates manually.", "PERMISSION_DENIED"); }
  private void locate(PluginCall call) {
    LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
    if (!lm.isProviderEnabled(LocationManager.GPS_PROVIDER) && !lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) { call.reject("Location is off · enable it or enter coordinates.", "LOCATION_OFF"); return; }
    if (cancellation != null) cancellation.cancel(); cancellation = new CancellationTokenSource();
    try {
      CurrentLocationRequest req = new CurrentLocationRequest.Builder().setPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY).setGranularity(Granularity.GRANULARITY_PERMISSION_LEVEL).setMaxUpdateAgeMillis(300000).setDurationMillis(15000).build();
      LocationServices.getFusedLocationProviderClient(getActivity()).getCurrentLocation(req, cancellation.getToken()).addOnSuccessListener(l -> {
        if (l == null) { call.reject("Location timed out", "TIMEOUT"); return; }
        JSObject r = new JSObject(); r.put("latitude", l.getLatitude()); r.put("longitude", l.getLongitude()); r.put("accuracy", l.getAccuracy()); r.put("source", "Android fused location");
        r.put("approximate", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED); call.resolve(r);
      }).addOnFailureListener(err -> call.reject("Location unavailable", "LOCATION_ERROR"));
    } catch (SecurityException ex) { call.reject("Permission required", "PERMISSION_DENIED"); }
  }

  // ---------------- speech ----------------
  @PluginMethod public void speak(PluginCall call) {
    if (!ttsReady) { call.reject("Text-to-speech engine not ready"); return; }
    tts.setSpeechRate(call.getFloat("rate", 0.85f)); tts.setPitch(call.getFloat("pitch", 1f));
    String lang = call.getString("lang", "en-GB"); tts.setLanguage(Locale.forLanguageTag(lang));
    tts.speak(call.getString("text", ""), TextToSpeech.QUEUE_FLUSH, null, "ls"); call.resolve();
  }
  @PluginMethod public void stopSpeaking(PluginCall call) { if (tts != null) tts.stop(); call.resolve(); }
  @PluginMethod public void dictate(PluginCall call) {
    Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
    i.putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("prompt", "Speak"));
    i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
    try { startActivityForResult(call, i, "dictationResult"); } catch (Exception e) { call.reject("No speech recognizer is installed on this phone."); }
  }
  @ActivityCallback private void dictationResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.reject("Dictation cancelled"); return; }
    ArrayList<String> t = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
    JSObject r = new JSObject(); r.put("text", t != null && !t.isEmpty() ? t.get(0) : ""); call.resolve(r);
  }

  // ---------------- session ----------------
  @PluginMethod public void sessionStart(PluginCall call) {
    if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(getContext(), "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) requestPermissionForAlias("notifications", call, "notifPerm");
    else startService(call);
  }
  @PermissionCallback private void notifPerm(PluginCall call) { startService(call); } // the service runs either way; the notification may be hidden
  private void startService(PluginCall call) {
    Intent i = new Intent(getContext(), LsSessionService.class).putExtra("title", call.getString("title", "Recording EEG session")).putExtra("text", call.getString("text", ""));
    ContextCompat.startForegroundService(getContext(), i); call.resolve();
  }
  @PluginMethod public void sessionStop(PluginCall call) { getContext().stopService(new Intent(getContext(), LsSessionService.class)); call.resolve(); }
  @PluginMethod public void keepScreenOn(PluginCall call) {
    boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
    getActivity().runOnUiThread(() -> { if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
    call.resolve();
  }

  // ---------------- secure store ----------------
  private static final String KEY_ALIAS = "libersamekh_secure_v1";
  private SecretKey key() throws Exception {
    KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
    if (ks.containsAlias(KEY_ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
    KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    kg.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
    return kg.generateKey();
  }
  private SharedPreferences prefs() { return getContext().getSharedPreferences("ls_secure", Context.MODE_PRIVATE); }
  @PluginMethod public void secureSet(PluginCall call) {
    try { Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key());
      byte[] ct = c.doFinal(call.getString("value", "").getBytes(StandardCharsets.UTF_8));
      prefs().edit().putString(call.getString("key"), Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP)).apply(); call.resolve();
    } catch (Exception e) { call.reject("Secure store failed: " + e.getMessage()); }
  }
  @PluginMethod public void secureGet(PluginCall call) {
    JSObject r = new JSObject(); String v = prefs().getString(call.getString("key"), null);
    if (v == null) { r.put("value", null); call.resolve(r); return; }
    try { String[] p = v.split(":"); Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
      r.put("value", new String(c.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), StandardCharsets.UTF_8)); call.resolve(r);
    } catch (Exception e) { call.reject("Secure store read failed"); }
  }
  @PluginMethod public void secureRemove(PluginCall call) { prefs().edit().remove(call.getString("key")).apply(); call.resolve(); }
}
