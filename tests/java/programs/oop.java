interface Forme { double PRIX = 2.5; double aire(); String nom(); }
abstract class Base implements Forme {
    protected String couleur = "bleu";
    private static int compteur;
    protected final int numero;
    public Base() { compteur++; numero = compteur; init(); }
    protected void init() { System.out.println("Base.init " + couleur); }
    public abstract double aire();
    public double prix() { return aire() * PRIX; }
    public String toString() { return numero + ":" + nom() + "=" + aire(); }
}
class Cercle extends Base {
    private double rayon = 1;
    public Cercle(double pRayon) { super(); rayon = pRayon; }
    protected void init() { System.out.println("Cercle.init " + rayon); }
    public double aire() { return Math.PI * Math.pow(rayon, 2); }
    public String nom() { return "cercle"; }
}
class Carre extends Base {
    private int cote;
    public Carre(int c) { cote = c; couleur = "rouge"; }
    public double aire() { return cote * cote; }
    public String nom() { return "carre " + couleur; }
    public String toString() { return "[" + super.toString() + "]"; }
}
class Noeud {
    int v; Noeud suivant;
    Noeud(int v, Noeud suivant) { this.v = v; this.suivant = suivant; }
    int somme() { return suivant == null ? v : v + suivant.somme(); }
}
class Main {
    static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
    static void f(int x) { System.out.println("int"); }
    static void f(long x) { System.out.println("long"); }
    static void f(double x) { System.out.println("double"); }
    static void f(Object x) { System.out.println("Object"); }
    static void f(Integer x) { System.out.println("Integer"); }
    static void f(char x) { System.out.println("char"); }
    static int g() { System.out.print("g"); return 1; }
    public static void main(String[] args) {
        Forme[] fs = { new Cercle(2), new Carre(3), new Cercle(0.5) };
        double t = 0;
        for (Forme x : fs) { System.out.println(x + " " + x.aire()); t += x.aire(); }
        System.out.println(t);
        System.out.println(((Base) fs[1]).prix() + " " + (fs[0] instanceof Cercle) + (fs[0] instanceof Carre));
        Noeud n = null;
        for (int i = 1; i < 5; i++) n = new Noeud(i, n);
        System.out.println(n.somme() + " " + n.suivant.v + " " + fib(15));
        f(1); f(1L); f(1f); f('c'); f("s"); f((Integer) 5); f((byte) 1); f(3.0);
        int a = 5;
        a = a++ + ++a;
        int b = a-- - --a;
        System.out.println(a + " " + b + " " + (a > 3 ? "grand" : "petit") + (a & 6) + (a | 1) + (a ^ 3) + (~a) + (a << 3) + (-a >> 1) + (-a >>> 28));
        boolean r = false;
        if (r = true) System.out.println("oui");
        if (false && g() == 1 | true) System.out.println(1);
        if (true || g() == 1) System.out.println(2);
        if (false & g() == 1) System.out.println(3);
        final int K;
        K = 4;
        System.out.println(K + Forme.PRIX);
        System.out.println(Math.round(2.5) + " " + Math.round(-2.5) + " " + Math.sqrt(2) + " " + Math.abs(-3) + Math.abs(-2.5) + Math.max(3, 4.0) + Math.min(1, 2) + Math.floor(-1.5) + Math.ceil(1.2) + Math.pow(2, 10) + Math.pow(2, 0.5) + (int) Math.pow(5, 3));
        System.out.println(5 / 0.0 + " " + 0.0 / 0 + " " + (int) (0.0 / 0) + (long) 1e30 + (int) -1e30 + (char) 65.7 + (float) 0.1 + (double) 0.1f);
        long L = 1L << 40; L >>>= 3; L += 0.5; L *= 2; int sh = 1 << 33;
        System.out.println(L + " " + sh + " " + (5L == 5) + (5 == 5.0) + ('a' == 97) + Long.MAX_VALUE);
        byte by = 10; by += 300; short st = (short) (by * 3); by++;
        System.out.println(by + " " + st);
        float fl = 1.1f * 3; fl /= 7;
        System.out.println(fl + " " + 1.0f * 16777217 + " " + 3.4e38f * 10 + " " + 1e-3f);
        int[] z = new int[2];
        Object o = z.length > 1 ? (Object) "deux" : 3;
        System.out.println(o);
        z[2] = 1;
    }
}
