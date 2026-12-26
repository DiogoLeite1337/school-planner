class Main {
    static final String MOT = "bon";
    static String inverser(String s) {
        String r = "";
        for (int i = s.length() - 1; i >= 0; i--) r += s.charAt(i);
        return r;
    }
    public static void main(String[] args) {
        String a = "bonjour", b = "bon", c = b + "jour";
        System.out.println((a == c) + " " + a.equals(c) + " " + (a == "bon" + "jour") + " " + (a == MOT + "jour"));
        System.out.println(inverser(a) + " " + a.toUpperCase() + " " + a.substring(3) + " " + a.substring(1, 4) + a.indexOf("jo") + a.indexOf('z'));
        System.out.println(a.contains("our") + " " + a.startsWith("bon") + " " + a.endsWith("x") + " " + "".isEmpty() + " " + a.replace('o', '0') + a.replace("on", "ien"));
        System.out.println("b".compareTo("a") + " " + "abc".compareTo("abcd") + " " + "Lea".equalsIgnoreCase("lEA") + " " + "  x ".trim() + "|");
        char k = a.charAt(0);
        System.out.println(k + a.charAt(1) + " " + (char) (k + 1) + (k == 'b') + (k < 'c'));
        System.out.println(String.valueOf(3.5) + String.valueOf(true) + Integer.parseInt("-42") + Double.parseDouble("1.5e2") + Integer.toString(7));
        System.out.println(String.format("%.2f|%5d|%-5d|%05d|%s|%c|%.0f|%,d|%8.3f|%b|%%|%x", 3.14159, 42, 42, 42, "x", 'y', 2.5, 1234567, -1.5, true, 255));
        System.out.printf("%.2f %.1f %.3f%n", 1.005, 0.25, 1e-5);
        StringBuilder sb = new StringBuilder();
        sb.append(1).append('a').append("b").append(2.0).append(true);
        System.out.println(sb.reverse().toString() + sb.length());
        String s = null;
        System.out.println(s + "x" + (s == null));
        int voyelles = 0;
        for (int i = 0; i < a.length(); i++) {
            switch (a.charAt(i)) {
                case 'a': case 'e': case 'i': case 'o': case 'u':
                    voyelles++;
                    break;
                default:
                    voyelles += 0;
            }
        }
        System.out.println(voyelles);
        switch (b) { case "bon": System.out.println("un"); case "x": System.out.println("deux"); break; case "y": System.out.println("trois"); }
        s = "été ça 'x' \"y\" \\ \t|";
        System.out.println(s + s.length() + "\u00e9");
        System.out.println(s.repeat(2).length() + " " + "a,b".concat("c") + "x".compareTo("y"));
    }
}
