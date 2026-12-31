package app.masrofi.budget;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** ملفات مؤقتة جوه كاش التطبيق: للمشاركة (نسخة احتياطية، Excel، صورة) ولصورة الفاتورة من الكاميرا. */
public class Files extends ContentProvider {
    static File dir(Context c) { File d = new File(c.getCacheDir(), "share"); d.mkdirs(); return d; }
    static File file(Context c, String name) { return new File(dir(c), name.replaceAll("[/\\\\\\x00]", "_").replace("..", "_")); }
    static Uri uri(File f) { return new Uri.Builder().scheme("content").authority("app.masrofi.budget.files").appendPath(f.getName()).build(); }

    @Override public boolean onCreate() { return true; }

    private File of(Uri u) { String n = u.getLastPathSegment(); return file(getContext(), n == null ? "x" : n); }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(of(u), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public Cursor query(Uri u, String[] cols, String s, String[] a, String o) {
        File f = of(u);
        if (cols == null) cols = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? f.getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) f.length() : null;
        MatrixCursor c = new MatrixCursor(cols, 1);
        c.addRow(row);
        return c;
    }

    @Override public String getType(Uri u) {
        String n = of(u).getName();
        String m = MainActivity.mime(n);
        return m;
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
