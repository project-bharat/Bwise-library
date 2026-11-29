package getcapacitor.community.contacts;

import android.Manifest;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Reuse the contacts library's package-private readers with a read-only permission alias.
@CapacitorPlugin(name = "LibraryContacts", permissions = {
    @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS })
})
public class LibraryContacts extends Plugin {
    @PluginMethod public void getContacts(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            call.reject("Contacts permission is required.");
            return;
        }

        ExecutorService executor = Executors.newSingleThreadExecutor();
        executor.execute(() -> {
            try {
                JSArray contacts = new JSArray();
                Contacts source = new Contacts(getActivity());
                GetContactsProjectionInput fields = new GetContactsProjectionInput(call.getObject("projection"));
                for (ContactPayload contact : source.getContacts(fields).values()) {
                    contacts.put(contact.getJSObject());
                }
                JSObject result = new JSObject();
                result.put("contacts", contacts);
                call.resolve(result);
            } catch (RuntimeException error) {
                call.reject("Could not read device contacts.", error);
            }
        });
        executor.shutdown();
    }
}
