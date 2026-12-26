"""A class of hand-ins for one test (3GIG), with what the checks have to say about each: used by checks.py"""
SOL = {
    'Compte.java': '''public class Compte {
    private String titulaire;
    private double solde;

    public Compte(String pTitulaire, double pSolde) {
        titulaire = pTitulaire;
        solde = pSolde;
    }

    public double getSolde() {
        return solde;
    }

    public void deposer(double pMontant) {
        if (pMontant > 0) {
            solde = solde + pMontant;
        } else {
            System.out.println("Montant incorrect");
        }
    }

    public boolean retirer(double pMontant) {
        if (pMontant <= solde) {
            solde = solde - pMontant;
            return true;
        } else {
            return false;
        }
    }

    public int anneesPour(double pBut, double pTaux) {
        int annees = 0;
        double montant = solde;
        while (montant < pBut) {
            montant = montant + montant * pTaux / 100;
            annees = annees + 1;
        }
        return annees;
    }
}
''',
    'Nombre.java': '''public class Nombre {
    private int valeur;

    public Nombre(int pValeur) {
        valeur = pValeur;
    }

    public boolean estPair() {
        return valeur % 2 == 0;
    }

    public int somme() {
        int total = 0;
        int i = 1;
        while (i <= valeur) {
            total = total + i;
            i = i + 1;
        }
        return total;
    }

    public void afficherTable() {
        int i = 1;
        while (i <= 10) {
            System.out.println(valeur + " x " + i + " = " + valeur * i);
            i = i + 1;
        }
    }
}
''',
}

# label, points, question
BAREME = [
    ('Attributs de Compte', 2, 'Question 1'),
    ('Constructeur de Compte', 2, 'Question 1'),
    ('getSolde()', 1, 'Question 1'),
    ('deposer()', 3, 'Question 1'),
    ('retirer()', 3, 'Question 1'),
    ('anneesPour()', 5, 'Question 2'),
    ('Constructeur de Nombre', 1, 'Question 3'),
    ('estPair()', 2, 'Question 3'),
    ('somme()', 4, 'Question 3'),
    ('afficherTable()', 3, 'Question 3'),
]


def change(*pairs, **files):
    """the solution with texts replaced; every text has to be there"""
    out = dict(SOL)
    for a, b in pairs:
        hits = [n for n in out if a in out[n]]
        assert hits, a
        for n in hits:
            out[n] = out[n].replace(a, b)
    for n, s in files.items():
        out[n + '.java'] = s
    return out


# name → (files, { check title: result }); what is not named has to be 'pass'
CLASS = {
    # ----- right, but solved in other ways: everything has to be right
    'Adam Alex': (change(), {}),
    'Berg Bea': (change(
        # for instead of while, a formula instead of a loop, this., other names, return in one line, extra method, other order
        ('''        int total = 0;
        int i = 1;
        while (i <= valeur) {
            total = total + i;
            i = i + 1;
        }
        return total;''', '''        if (valeur < 1) return 0;
        return valeur * (valeur + 1) / 2;'''),
        ('''        int i = 1;
        while (i <= 10) {
            System.out.println(valeur + " x " + i + " = " + valeur * i);
            i = i + 1;
        }''', '''        for (int k = 1; k < 11; k++) {
            int r = k * valeur;
            System.out.print(valeur + " x ");
            System.out.println(k + " = " + r);
        }'''),
        ('''        if (pMontant <= solde) {
            solde = solde - pMontant;
            return true;
        } else {
            return false;
        }''', '''        boolean ok = !(pMontant > this.solde);
        if (ok) this.solde -= pMontant;
        return ok;''')), {}),
    'Conti Carla': (change(Compte='''class Compte {
  private String titulaire; private double solde;
  private void change(double x) { solde += x; }
  Compte(String t, double s) { this.titulaire = t; change(s); }
  public int anneesPour(double b, double t) { return cherche(solde, b, t); }
  private int cherche(double m, double b, double t) { if (m >= b) return 0; return 1 + cherche(m * (1 + t / 100), b, t); }
  public boolean retirer(double m) { if (solde < m) return false; change(-m); return true; }
  public void deposer(double m) { if (m <= 0) { System.out.println("Montant incorrect"); return; } change(m); }
  public double getSolde() { double s = solde; return s; }
}
'''), {'Attributes of Compte': 'pass', 'Compte()': 'pass'}),
    # ----- small things to look at, never “wrong”
    'Diaz Dany': (change(('            total = total + i;', '            total = total + i')), {'somme()': 'repair'}),  # forgotten ;
    'Engel Eva': (change(('public boolean estPair()', 'public boolean estPaire()'), ('getSolde', 'getSold')), {'estPair()': 'name', 'getSolde()': 'name'}),
    'Faber Finn': (change(('"Montant incorrect"', '"montant incorrect !"'), ('" x "', '"x"'), ('" = "', '"="')), {'deposer()': 'near', 'afficherTable()': 'near'}),
    'Garcia Gil': (change(('public int somme() {', 'public void somme() {'), ('        return total;', '        System.out.println(total);')), {'somme()': 'near'}),
    # ----- one mistake counts once
    'Haas Hugo': (change(('        solde = pSolde;', '        pSolde = solde;')),
                  {'Compte()': 'fail', 'getSolde()': 'follow', 'deposer()': 'follow', 'retirer()': 'follow', 'anneesPour()': 'follow'}),
    'Ivanova Ira': (change(('    public Nombre(int pValeur) {', '    public void Nombre(int pValeur) {')),
                    {'Nombre()': 'call', 'estPair()': 'follow', 'somme()': 'follow', 'afficherTable()': 'follow'}),
    # ----- really wrong
    'Jung Jan': (change(('i <= valeur', 'i < valeur'), ('valeur % 2 == 0', 'valeur / 2 == 0'), ('pMontant > 0', 'pMontant < 0')),
                 {'somme()': 'fail', 'estPair()': 'fail', 'deposer()': 'fail'}),
    'Klein Kim': (change(('            annees = annees + 1;', ''), ('            montant = montant + montant * pTaux / 100;', '            annees++;')), {'anneesPour()': 'loop'}),
    'Lopes Lia': (change(('return valeur % 2 == 0;', 'return valeur % 0 == 0;'), ('i <= 10', 'i <= 9'), ('''            solde = solde - pMontant;
''', '')), {'estPair()': 'crash', 'afficherTable()': 'fail', 'retirer()': 'fail'}),
    # ----- does not compile: only the broken method is touched
    'Muller Max': (change(('return valeur % 2 == 0;', 'return valeurs % 2 == 0;'), ('        return annees;\n    }\n', '        return annees;\n')),
                   {'estPair()': 'broken'}),
    # ----- something the planner does not know: “look yourself”, not “wrong”
    'Neumann Noa': (change(('return valeur % 2 == 0;', 'return java.util.stream.IntStream.of(valeur).allMatch(x -> x % 2 == 0);')), {'estPair()': 'hand'}),
    # ----- not finished
    'Orban Ole': ({'Compte.java': SOL['Compte.java'].split('    public boolean retirer')[0] + '}\n'},
                  {'retirer()': 'missing', 'anneesPour()': 'missing', 'Attributes of Nombre': 'missing', 'Nombre()': 'missing', 'estPair()': 'missing', 'somme()': 'missing', 'afficherTable()': 'missing'}),
    'Petry Pol': (change(('private double solde', 'public int solde'), ('pSolde;', '(int) pSolde;'), ('solde = solde + pMontant', 'solde = (int) (solde + pMontant)'), ('solde = solde - pMontant', 'solde = (int) (solde - pMontant)')), None),
}
