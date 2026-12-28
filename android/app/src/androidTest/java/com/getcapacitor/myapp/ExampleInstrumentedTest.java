package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import android.content.Context;
import com.fampocket.app.MainActivity;
import androidx.test.core.app.ActivityScenario;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.Scanner;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Instrumented test, which will execute on an Android device.
 *
 * @see <a href="http://d.android.com/tools/testing">Testing documentation</a>
 */
@RunWith(AndroidJUnit4.class)
public class ExampleInstrumentedTest {

    @Test
    public void useAppContext() throws Exception {
        // Context of the app under test.
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();

        assertEquals("com.fampocket.app", appContext.getPackageName());
    }

    private String evaluate(ActivityScenario<MainActivity> scenario, String js) throws Exception {
        ArrayBlockingQueue<String> result = new ArrayBlockingQueue<>(1);
        scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(js, result::offer));
        return result.poll(5, TimeUnit.SECONDS);
    }

    @Test public void nativeQueueSurvivesReopen() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getContext();
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class);
             Scanner fixture = new Scanner(context.getAssets().open("native.js"), "UTF-8")) {
            for (int i = 0; i < 100; i++) {
                if ("true".equals(evaluate(scenario, "!!document.querySelector('#root > *')"))) break;
                Thread.sleep(150);
            }
            evaluate(scenario, fixture.useDelimiter("\\A").next());
            String value = "";
            for (int i = 0; i < 120; i++) {
                value = evaluate(scenario, "window.fpNativeResult || ''");
                if (value != null && value.length() > 2) break;
                Thread.sleep(150);
            }
            assertEquals("\"pass\"", value);
        }
    }
}
