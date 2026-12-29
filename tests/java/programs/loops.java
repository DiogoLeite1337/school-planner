class Calcul {
    private int valeur;
    public Calcul(int pValeur) { valeur = pValeur; }
    public int pgcd(int pB) {
        int a = valeur;
        int b = pB;
        while (a != b) {
            if (a > b) { a = a - b; } else { b = b - a; }
        }
        return a;
    }
    public boolean estPremier() {
        if (valeur < 2) { return false; }
        int d = 2;
        while (d * d <= valeur) {
            if (valeur % d == 0) return false;
            d++;
        }
        return true;
    }
    public long factorielle() {
        long r = 1;
        for (int i = 2; i <= valeur; i++) { r = r * i; }
        return r;
    }
    public int somme() {
        int s = 0;
        for (int i = valeur; i > 0; i--) s += i;
        return s;
    }
    public void triangle() {
        for (int i = 1; i <= valeur; i++) {
            for (int j = 0; j < i; j++) { System.out.print("*"); }
            System.out.println();
        }
    }
    public int chiffres() {
        int n = valeur, k = 0;
        do { n /= 10; k++; } while (n > 0);
        return k;
    }
    public int suite() {
        int n = valeur, k = 0;
        for (;;) {
            if (n == 1) break;
            if (n % 2 == 0) n = n / 2; else n = 3 * n + 1;
            k++;
            if (k > 1000) return -1;
        }
        return k;
    }
    public String mention() {
        if (valeur >= 50) { return "très bien"; }
        else if (valeur >= 40) { return "bien"; }
        else { if (valeur >= 30 && valeur != 35) return "suffisant"; }
        return "insuffisant";
    }
}
class Main {
    public static void main(String[] args) {
        for (int n = 1; n < 62; n += 5) {
            Calcul c = new Calcul(n);
            System.out.println(n + ": " + c.pgcd(12) + " " + c.estPremier() + " " + c.factorielle() + " " + c.somme() + " " + c.chiffres() + " " + c.suite() + " " + c.mention());
        }
        new Calcul(4).triangle();
        int x = 0;
        while (true) {
            x++;
            if (x == 3) continue;
            if (x > 6) break;
            System.out.print(x + ",");
        }
        System.out.println();
        for (int i = 0, j = 10; i < j; i++, j--) System.out.print(i * j + " ");
        System.out.println();
    }
}
