package com.bharatrasve.bwiselibrary;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.journeyapps.barcodescanner.CaptureActivity;
import com.journeyapps.barcodescanner.DecoratedBarcodeView;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import java.io.InputStream;

public class PortraitShelfCapture extends CaptureActivity {
    private DecoratedBarcodeView scanner;
    private boolean torchOn;
    private boolean mr, hi;
    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private String label(String en, String mar, String hin) { return mr ? mar : hi ? hin : en; }
    private GradientDrawable shape(int color, int radius) {
        GradientDrawable d = new GradientDrawable(); d.setColor(color); d.setCornerRadius(dp(radius)); return d;
    }
    private TextView text(String value, int size) {
        TextView v = new TextView(this); v.setText(value); v.setTextColor(Color.WHITE); v.setTextSize(size); v.setGravity(Gravity.CENTER); return v;
    }
    @Override protected DecoratedBarcodeView initializeContent() {
        String language = getIntent().getStringExtra("BWISE_LANGUAGE");
        mr = "mr".equals(language); hi = "hi".equals(language);
        scanner = super.initializeContent();
        ((ViewGroup) scanner.getParent()).removeView(scanner);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL); root.setBackgroundColor(Color.rgb(14,31,28));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root,(v,i)-> {
            androidx.core.graphics.Insets safe=i.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(dp(16)+safe.left,dp(12)+safe.top,dp(16)+safe.right,dp(12)+safe.bottom); return i;
        });
        TextView back=text("←",28); back.setGravity(Gravity.START); back.setContentDescription(label("Back","मागे","वापस")); back.setOnClickListener(v->finish());
        root.addView(back,new LinearLayout.LayoutParams(-1,dp(44)));
        root.addView(text(label("Scan ISBN Barcode","ISBN बारकोड स्कॅन करा","ISBN बारकोड स्कैन करें"),22));
        root.addView(text(label("Align the book's back-cover barcode inside the frame","पुस्तकाच्या पाठीमागील बारकोड चौकटीमध्ये आणा","पुस्तक के पीछे का बारकोड चौखट में रखें"),14));
        root.addView(new View(this),new LinearLayout.LayoutParams(1,0,1));
        FrameLayout frame=new FrameLayout(this); frame.setBackground(shape(Color.BLACK,20)); frame.setClipToOutline(true);
        root.addView(frame,new LinearLayout.LayoutParams(dp(260),dp(260)));
        frame.addView(scanner,new FrameLayout.LayoutParams(-1,-1));
        scanner.setStatusText("");
        scanner.getViewFinder().setVisibility(View.GONE);
        scanner.getBarcodeView().setMarginFraction(0.05);
        scanner.getBarcodeView().getCameraSettings().setAutoFocusEnabled(true);
        scanner.getBarcodeView().getCameraSettings().setContinuousFocusEnabled(true);
        frame.addView(new View(this) {
            final Paint p=new Paint(3);
            @Override protected void onDraw(Canvas c) {
                p.setColor(0xff2dd4bf); p.setStrokeWidth(dp(3)); p.setStrokeCap(Paint.Cap.ROUND);
                float m=dp(10), l=dp(25), w=getWidth()-m,h=getHeight()-m;
                for(float x:new float[]{m,w}) for(float y:new float[]{m,h}) {
                    c.drawLine(x,y,x+(x==m?l:-l),y,p); c.drawLine(x,y,x,y+(y==m?l:-l),p);
                }
                p.setStrokeWidth(dp(1)); c.drawLine(m,getHeight()/2f,w,getHeight()/2f,p);
            }
        },new FrameLayout.LayoutParams(-1,-1));
        frame.setOnClickListener(v -> {
            if (!scanner.getBarcodeView().isPreviewActive()) return;
            // Restart continuous autofocus without changing the active decode callback.
            scanner.changeCameraParameters(params -> {
                java.util.List<String> modes=params.getSupportedFocusModes();
                if(modes!=null && modes.contains(android.hardware.Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                    params.setFocusMode(android.hardware.Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
                return params;
            });
            frame.animate().alpha(0.8f).setDuration(80).withEndAction(()->frame.animate().alpha(1f).setDuration(120).start()).start();
        });
        LinearLayout actions=new LinearLayout(this); actions.setGravity(Gravity.CENTER); actions.setPadding(0,dp(20),0,0); root.addView(actions);
        addAction(actions,R.drawable.ic_scan_gallery,label("Upload ISBN","गॅलरीमधून अपलोड","गैलरी से अपलोड"),v-> {
            Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT); pick.setType("image/*"); pick.addCategory(Intent.CATEGORY_OPENABLE); startActivityForResult(pick,42);
        });
        ImageButton torch=addAction(actions,R.drawable.ic_scan_torch,label("Torch","टॉर्च","टॉर्च"),v-> {
            if(torchOn) scanner.setTorchOff(); else scanner.setTorchOn();
        });
        torch.setEnabled(getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH));
        scanner.setTorchListener(new DecoratedBarcodeView.TorchListener(){
            public void onTorchOn(){torchOn=true;torch.setBackground(shape(0xff14b8a6,26));}
            public void onTorchOff(){torchOn=false;torch.setBackground(shape(0x1fffffff,26));}
        });
        root.addView(new View(this),new LinearLayout.LayoutParams(1,0,1));
        ImageView brand=new ImageView(this); brand.setImageResource(R.drawable.scanner_brand); brand.setScaleType(ImageView.ScaleType.FIT_CENTER); brand.setContentDescription("B-wise Library"); root.addView(brand,new LinearLayout.LayoutParams(dp(160),dp(42)));
        return scanner;
    }
    private ImageButton addAction(LinearLayout parent,int icon,String title,View.OnClickListener click){
        LinearLayout group=new LinearLayout(this); group.setOrientation(LinearLayout.VERTICAL); group.setGravity(Gravity.CENTER); parent.addView(group,new LinearLayout.LayoutParams(dp(145),-2));
        ImageButton button=new ImageButton(this); button.setImageResource(icon); button.setScaleType(ImageView.ScaleType.CENTER); button.setBackground(shape(0x1fffffff,26)); button.setContentDescription(title); button.setOnClickListener(click); group.addView(button,new LinearLayout.LayoutParams(dp(52),dp(52)));
        TextView caption=text(title,12); caption.setPadding(0,dp(8),0,0); group.addView(caption); return button;
    }
    private static boolean validIsbn(String raw){
        if(raw==null)return false;
        String v=raw.replaceAll("[\\s-]","").toUpperCase(java.util.Locale.ROOT);
        if(v.matches("97[89][0-9]{10}")){
            int sum=0;for(int i=0;i<13;i++)sum+=(v.charAt(i)-'0')*(i%2==0?1:3);return sum%10==0;
        }
        if(v.matches("[0-9]{9}[0-9X]")){
            int sum=0;for(int i=0;i<10;i++)sum+=(v.charAt(i)=='X'?10:v.charAt(i)-'0')*(10-i);return sum%11==0;
        }
        return false;
    }
    static String decodeImage(android.content.Context context, android.net.Uri uri) {
            String value=null;
            try {
                BitmapFactory.Options opts=new BitmapFactory.Options(); opts.inJustDecodeBounds=true;
                try(InputStream in=context.getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,opts);}
                opts.inSampleSize=1; while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>2400)opts.inSampleSize*=2;
                opts.inJustDecodeBounds=false;
                Bitmap b; try(InputStream in=context.getContentResolver().openInputStream(uri)){b=BitmapFactory.decodeStream(in,null,opts);}
                if(b!=null){
                    try {
                        java.util.Map<DecodeHintType,Object> hints=new java.util.EnumMap<>(DecodeHintType.class);
                        hints.put(DecodeHintType.TRY_HARDER,true);
                        hints.put(DecodeHintType.POSSIBLE_FORMATS,java.util.Arrays.asList(BarcodeFormat.EAN_13,BarcodeFormat.CODE_128,BarcodeFormat.CODE_39));
                        for(int angle=0;angle<360 && value==null;angle+=90){
                            Matrix matrix=new Matrix();matrix.postRotate(angle);
                            Bitmap rotated=angle==0?b:Bitmap.createBitmap(b,0,0,b.getWidth(),b.getHeight(),matrix,true);
                            try{
                                int w=rotated.getWidth(),h=rotated.getHeight();int[] pixels=new int[w*h];rotated.getPixels(pixels,0,w,0,0,w,h);
                                RGBLuminanceSource source=new RGBLuminanceSource(w,h,pixels);
                                for(LuminanceSource candidate:new LuminanceSource[]{source,source.invert()}){
                                    try{String raw=new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(candidate)),hints).getText();
                                        if(validIsbn(raw)){value=raw;break;}
                                    }catch(ReaderException ignored){}
                                }
                            }finally{if(rotated!=b)rotated.recycle();}
                        }
                    }finally{b.recycle();}
                }
            }catch(Exception ignored){}
            return value;
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=42 || result!=Activity.RESULT_OK || data==null || data.getData()==null)return;
        final android.net.Uri uri=data.getData();
        new Thread(()->{
            final String code=decodeImage(this,uri);
            runOnUiThread(()->{if(isFinishing()||isDestroyed())return;if(code!=null){Intent out=new Intent();out.putExtra("SCAN_RESULT",code);setResult(Activity.RESULT_OK,out);finish();}else Toast.makeText(this,label("No valid ISBN found","बारकोड सापडला नाही","बारकोड नहीं मिला"),Toast.LENGTH_SHORT).show();});
        }).start();
    }
}
