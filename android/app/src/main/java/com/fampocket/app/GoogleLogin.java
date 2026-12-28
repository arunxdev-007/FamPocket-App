package com.fampocket.app;

import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "GoogleLogin")
public class GoogleLogin extends Plugin {
    @PluginMethod public void signIn(PluginCall call) {
        String id = call.getString("clientId");
        if (id == null || id.isEmpty()) { call.reject("Missing client ID"); return; }
        getActivity().runOnUiThread(() -> {
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(new GetSignInWithGoogleOption.Builder(id).build()).build();
            CredentialManager.create(getActivity()).getCredentialAsync(getActivity(), request, null,
                androidx.core.content.ContextCompat.getMainExecutor(getActivity()),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    public void onResult(GetCredentialResponse result) {
                        try {
                            String token = GoogleIdTokenCredential.createFrom(result.getCredential().getData()).getIdToken();
                            JSObject response = new JSObject();
                            response.put("credential", token);
                            call.resolve(response);
                        } catch (Exception e) { call.reject("Invalid sign-in response"); }
                    }
                    public void onError(GetCredentialException e) {
                        call.reject("Google sign-in did not finish. Check your connection and try again.");
                    }
                });
        });
    }
}

