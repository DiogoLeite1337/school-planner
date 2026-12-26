class Rectangle {
    private double longueur;
    private double largeur;
    private static int nombre = 0;
    public Rectangle(double pLongueur, double pLargeur) {
        longueur = pLongueur;
        largeur = pLargeur;
        nombre++;
    }
    public Rectangle(double pCote) {
        this(pCote, pCote);
    }
    public double calculerSurface() {
        return longueur * largeur;
    }
    public boolean estCarre() {
        return longueur == largeur;
    }
    public void agrandir(double pFacteur) {
        longueur = longueur * pFacteur;
        largeur *= pFacteur;
    }
    public static int getNombre() { return nombre; }
    public String toString() { return "Rectangle " + longueur + " x " + largeur; }
}
class Main {
    public static void main(String[] args) {
        Rectangle r = new Rectangle(3, 4.5);
        System.out.println(r.calculerSurface());
        System.out.println(r.estCarre() + " " + new Rectangle(2).estCarre());
        r.agrandir(1.1);
        System.out.println(r);
        System.out.println("Nombre : " + Rectangle.getNombre());
        int a = 7, b = 2;
        System.out.println(a / b + " " + a % b + " " + a / 2.0 + " " + (double) a / b + " " + (a + b) + a + b);
        System.out.println(-7 / 2 + " " + -7 % 2 + " " + 7 % -2 + " " + -7.5 % 2);
        double d = 10;
        int i = (int) 3.99 + (int) -3.99;
        long l = 3000000000L;
        System.out.println(d + " " + i + " " + l * 4 + " " + (int) l + " " + (short) 70000 + " " + (byte) 200);
        char c = 'a';
        c++;
        c += 2;
        System.out.println(c + " " + (c + 1) + " " + (char) (c + 1) + " " + (int) c);
        System.out.println(1 + 2 + "x" + 1 + 2 + 'c' + 1.0f + true + null);
        System.out.println(0.1 + 0.2);
        System.out.println(1e7 + " " + 1.0E-5 + " " + 123456789.123 + " " + 0.001 + " " + 100.0 / 3 + " " + 1.0f / 3);
        System.out.println(Integer.MAX_VALUE + 1);
        System.out.println(1 / 2 * 2.0 + " " + 5 / 9 * (100 - 32));
    }
}
