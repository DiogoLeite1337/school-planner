import java.util.ArrayList;
import java.util.List;

class Eleve {
    private String nom;
    private double[] notes;
    private int nombre;
    public Eleve(String pNom, int pMax) { nom = pNom; notes = new double[pMax]; nombre = 0; }
    public void ajouter(double pNote) {
        if (nombre < notes.length) { notes[nombre] = pNote; nombre++; }
    }
    public double moyenne() {
        if (nombre == 0) return 0;
        double s = 0;
        for (int i = 0; i < nombre; i++) { s = s + notes[i]; }
        return s / nombre;
    }
    public double max() {
        double m = notes[0];
        for (double n : notes) if (n > m) m = n;
        return m;
    }
    public String getNom() { return nom; }
    public boolean equals(Object o) { return o instanceof Eleve && ((Eleve) o).nom.equals(nom); }
}
class Main {
    static int[] trier(int[] t) {
        for (int i = 0; i < t.length - 1; i++)
            for (int j = 0; j < t.length - 1 - i; j++)
                if (t[j] > t[j + 1]) { int x = t[j]; t[j] = t[j + 1]; t[j + 1] = x; }
        return t;
    }
    public static void main(String[] args) {
        Eleve e = new Eleve("Lea", 3);
        e.ajouter(12.5); e.ajouter(14); e.ajouter(8); e.ajouter(20);
        System.out.println(e.moyenne() + " " + e.max() + " " + e.getNom());
        int[] t = {5, 3, 9, -1, 0};
        for (int x : trier(t)) System.out.print(x + " ");
        System.out.println(t.length);
        int[][] m = new int[3][4];
        for (int i = 0; i < 3; i++) for (int j = 0; j < m[i].length; j++) m[i][j] = i * j;
        System.out.println(m[2][3] + m[1][1]);
        String[] noms = {"a", null, "c"};
        noms[1] = "b" + noms.length;
        System.out.println(noms[0] + noms[1] + noms[2]);
        ArrayList<Integer> l = new ArrayList<>();
        for (int i = 0; i < 6; i++) l.add(i * i);
        l.remove(2); l.remove(Integer.valueOf(25)); l.add(1, 99); l.set(0, l.get(0) + 7);
        System.out.println(l + " " + l.size() + " " + l.contains(9) + " " + l.indexOf(16) + l.isEmpty());
        int s = 0;
        for (int x : l) s += x;
        System.out.println(s);
        List<Eleve> es = new ArrayList<Eleve>();
        es.add(e); es.add(new Eleve("Tom", 1));
        System.out.println(es.contains(new Eleve("Tom", 5)) + " " + es.indexOf(new Eleve("Zoe", 5)));
        for (Eleve x : es) System.out.print(x.getNom() + ";");
        System.out.println();
        Integer p = 127, q = 127, u = 1000, v = 1000;
        System.out.println((p == q) + " " + (u == v) + " " + u.equals(v) + " " + (u <= v));
        double[] d = new double[2];
        d[0] += 1; d[1]--; ++d[1];
        int k = 0;
        t[k++] = t[k] + 10;
        System.out.println(d[0] + d[1] + " " + t[0] + " " + k + new boolean[1][0].length + new String[2][2][0].length);
        ArrayList<ArrayList<String>> g = new ArrayList<>();
        ArrayList<String> g0 = new ArrayList<>(); g.add(g0);
        g.get(0).add("x");
        System.out.println(g);
        ArrayList<Double> n = new ArrayList<Double>();
        n.add(2.5); n.add((double) 3);
        double total = 0;
        for (double x : n) total += x;
        System.out.println(total / n.size() + " " + n);
        char[] cs = "java".toCharArray();
        cs[0]++;
        System.out.println(cs[0] + "" + cs[1] + cs.length);
    }
}
