package com.journal.sanctuary;

import android.os.Build;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        
        // Get the WebView from BridgeActivity
        WebView webView = getBridge().getWebView();
        
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            
            // Enable responsive viewport
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
            
            // Enable zoom if needed (for accessibility)
            settings.setSupportZoom(true);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            
            // Enable JavaScript (should already be enabled)
            settings.setJavaScriptEnabled(true);
            
            // Allow mixed content (for local development)
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            
            // Enable DOM storage
            settings.setDomStorageEnabled(true);
            
            // Enable database
            settings.setDatabaseEnabled(true);
            
            // Allow file access
            settings.setAllowFileAccess(true);
            settings.setAllowContentAccess(true);
            
            // Enable safe area insets on Android 9+
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                webView.setLayerType(WebView.LAYER_TYPE_HARDWARE, null);
            }
            
            // Set viewport meta tag handling
            settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.TEXT_AUTOSIZING);
        }
    }
}
