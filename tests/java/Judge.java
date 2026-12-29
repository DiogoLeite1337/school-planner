import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import javax.tools.*;

/** The real Java as a judge: compiles and runs many small programs, one result per program.
    Input: "=== name" and below it the text of Main.java. Output: "=== name", then "ERR line line …" or "OK",
    "EX type line" when it ended with an exception, "LOOP" when it did not end, and what was printed. */
public class Judge {
    static class Src extends SimpleJavaFileObject {
        final String text;
        Src(String text) { super(URI.create("string:///Main.java"), Kind.SOURCE); this.text = text; }
        public CharSequence getCharContent(boolean b) { return text; }
    }
    static class Out extends SimpleJavaFileObject {
        final ByteArrayOutputStream b = new ByteArrayOutputStream();
        Out(String n) { super(URI.create("mem:///" + n + ".class"), Kind.CLASS); }
        public OutputStream openOutputStream() { return b; }
    }
    static class Mem extends ForwardingJavaFileManager<JavaFileManager> {
        final Map<String, Out> classes = new HashMap<>();
        Mem(JavaFileManager m) { super(m); }
        public JavaFileObject getJavaFileForOutput(Location l, String n, JavaFileObject.Kind k, FileObject s) {
            Out o = new Out(n); classes.put(n, o); return o;
        }
    }
    static class Loader extends ClassLoader {
        final Map<String, Out> c;
        Loader(Map<String, Out> c) { this.c = c; }
        protected Class<?> findClass(String n) throws ClassNotFoundException {
            Out o = c.get(n);
            if (o == null) throw new ClassNotFoundException(n);
            byte[] b = o.b.toByteArray();
            return defineClass(n, b, 0, b.length);
        }
    }
    static class Cut extends OutputStream {
        final ByteArrayOutputStream b = new ByteArrayOutputStream();
        public void write(int x) { if (b.size() < 100000) b.write(x); else throw new IllegalStateException("LOOP"); }
        public void write(byte[] a, int o, int n) { if (b.size() < 100000) b.write(a, o, n); else throw new IllegalStateException("LOOP"); }
    }

    public static void main(String[] a) throws Exception {
        JavaCompiler jc = ToolProvider.getSystemJavaCompiler();
        StandardJavaFileManager std = jc.getStandardFileManager(null, null, null);
        PrintStream real = new PrintStream(new FileOutputStream(a[1]), false, "UTF-8");
        Locale.setDefault(Locale.ROOT);
        String[] parts = Files.readString(Path.of(a[0])).split("(?m)^=== ");
        for (int i = 1; i < parts.length; i++) {
            int nl = parts[i].indexOf('\n');
            String name = parts[i].substring(0, nl), text = parts[i].substring(nl + 1);
            DiagnosticCollector<JavaFileObject> d = new DiagnosticCollector<>();
            Mem mem = new Mem(std);
            boolean ok = jc.getTask(null, mem, d, List.of("-Xlint:none", "-proc:none", "-Xmaxerrs", "1000"), null, List.of(new Src(text))).call();
            real.println("=== " + name);
            if (!ok) {
                StringBuilder s = new StringBuilder("ERR");
                for (Diagnostic<?> x : d.getDiagnostics())
                    if (x.getKind() == Diagnostic.Kind.ERROR) s.append(' ').append(x.getLineNumber()).append(':').append(x.getCode().replace("compiler.err.", ""));
                real.println(s);
                continue;
            }
            if (name.startsWith("!")) { real.println("LOOP"); continue; } // the planner says it does not end: only compiled here
            Cut out = new Cut();
            String[] end = {"LOOP"};
            Class<?> main;
            try { main = new Loader(mem.classes).loadClass("Main"); } catch (ClassNotFoundException e) { real.println("NOMAIN"); continue; }
            PrintStream old = System.out;
            System.setOut(new PrintStream(out, true, "UTF-8"));
            Thread t = new Thread(null, () -> {
                try {
                    var m = main.getDeclaredMethod("main", String[].class);
                    m.setAccessible(true);
                    m.invoke(null, (Object) new String[0]);
                    end[0] = "OK";
                } catch (java.lang.reflect.InvocationTargetException e) {
                    Throwable c = e.getCause();
                    if (c instanceof ExceptionInInitializerError && c.getCause() != null) c = c.getCause();
                    if ("LOOP".equals(c.getMessage())) return;
                    int line = 0;
                    for (StackTraceElement x : c.getStackTrace()) if ("Main.java".equals(x.getFileName())) { line = x.getLineNumber(); break; }
                    end[0] = "EX " + c.getClass().getSimpleName() + " " + line;
                } catch (NoSuchMethodException e) { end[0] = "NOMAIN"; } catch (Throwable e) { end[0] = "?? " + e; }
            }, "run", 1 << 24);
            t.setDaemon(true);
            t.start();
            t.join(1500);
            boolean hung = t.isAlive();
            System.out.flush();
            System.setOut(old);
            if (hung) { end[0] = "LOOP"; t.setPriority(1); }
            real.println(end[0]);
            if (!end[0].equals("LOOP")) real.println(out.b.toString(StandardCharsets.UTF_8));
        }
        real.close();
        System.exit(0);
    }
}
