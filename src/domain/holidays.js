/* School holidays of Luxembourg */
/* Official Luxembourg school calendar (men.public.lu) — 2026/27 to 2028/29 */
const HOLIDAYS = [
  { id: 'as26', start: '2026-10-31', end: '2026-11-08', en: 'All Saints holiday', de: 'Allerheiligenferien', fr: 'Congé de la Toussaint' },
  { id: 'xmas26', start: '2026-12-19', end: '2027-01-03', en: 'Christmas holiday', de: 'Weihnachtsferien', fr: 'Vacances de Noël' },
  { id: 'carn27', start: '2027-02-06', end: '2027-02-14', en: 'Carnival holiday', de: 'Karnevalsferien', fr: 'Congé de Carnaval' },
  { id: 'east27', start: '2027-03-27', end: '2027-04-11', en: 'Easter holiday', de: 'Osterferien', fr: 'Vacances de Pâques' },
  { id: 'lab27', start: '2027-05-01', end: '2027-05-01', en: 'Labour Day', de: 'Tag der Arbeit', fr: 'Fête du Travail' },
  { id: 'asc27', start: '2027-05-06', end: '2027-05-06', en: 'Ascension Day', de: 'Christi Himmelfahrt', fr: 'Ascension' },
  { id: 'pentm27', start: '2027-05-17', end: '2027-05-17', en: 'Whit Monday', de: 'Pfingstmontag', fr: 'Lundi de Pentecôte' },
  { id: 'pent27', start: '2027-05-29', end: '2027-06-06', en: 'Pentecost holiday', de: 'Pfingstferien', fr: 'Congé de la Pentecôte' },
  { id: 'gd27', start: '2027-06-23', end: '2027-06-23', en: 'National Day', de: 'Nationalfeiertag', fr: 'Fête nationale' },
  { id: 'sum27', start: '2027-07-16', end: '2027-09-14', en: 'Summer holiday', de: 'Sommerferien', fr: "Vacances d'été" },
  { id: 'as27', start: '2027-10-30', end: '2027-11-07', en: 'All Saints holiday', de: 'Allerheiligenferien', fr: 'Congé de la Toussaint' },
  {
    id: 'nic27',
    start: '2027-12-06',
    end: '2027-12-06',
    en: 'St Nicholas (primary only)',
    de: 'Nikolaustag (nur Grundschule)',
    fr: 'Saint-Nicolas (fondamental)',
    fundOnly: true,
  },
  { id: 'xmas27', start: '2027-12-18', end: '2028-01-02', en: 'Christmas holiday', de: 'Weihnachtsferien', fr: 'Vacances de Noël' },
  { id: 'carn28', start: '2028-02-12', end: '2028-02-20', en: 'Carnival holiday', de: 'Karnevalsferien', fr: 'Congé de Carnaval' },
  { id: 'east28', start: '2028-04-01', end: '2028-04-16', en: 'Easter holiday', de: 'Osterferien', fr: 'Vacances de Pâques' },
  { id: 'easm28', start: '2028-04-17', end: '2028-04-17', en: 'Easter Monday', de: 'Ostermontag', fr: 'Lundi de Pâques' },
  { id: 'lab28', start: '2028-05-01', end: '2028-05-01', en: 'Labour Day', de: 'Tag der Arbeit', fr: 'Fête du Travail' },
  { id: 'eu28', start: '2028-05-09', end: '2028-05-09', en: 'Europe Day', de: 'Europatag', fr: "Journée de l'Europe" },
  { id: 'asc28', start: '2028-05-25', end: '2028-05-25', en: 'Ascension Day', de: 'Christi Himmelfahrt', fr: 'Ascension' },
  { id: 'pent28', start: '2028-05-27', end: '2028-06-04', en: 'Pentecost holiday', de: 'Pfingstferien', fr: 'Congé de la Pentecôte' },
  { id: 'pentm28', start: '2028-06-05', end: '2028-06-05', en: 'Whit Monday', de: 'Pfingstmontag', fr: 'Lundi de Pentecôte' },
  { id: 'gd28', start: '2028-06-23', end: '2028-06-23', en: 'National Day', de: 'Nationalfeiertag', fr: 'Fête nationale' },
  { id: 'sum28', start: '2028-07-14', end: '2028-09-14', en: 'Summer holiday', de: 'Sommerferien', fr: "Vacances d'été" },
  { id: 'as28', start: '2028-10-28', end: '2028-11-05', en: 'All Saints holiday', de: 'Allerheiligenferien', fr: 'Congé de la Toussaint' },
  {
    id: 'nic28',
    start: '2028-12-06',
    end: '2028-12-06',
    en: 'St Nicholas (primary only)',
    de: 'Nikolaustag (nur Grundschule)',
    fr: 'Saint-Nicolas (fondamental)',
    fundOnly: true,
  },
  { id: 'xmas28', start: '2028-12-16', end: '2028-12-31', en: 'Christmas holiday', de: 'Weihnachtsferien', fr: 'Vacances de Noël' },
  { id: 'ny29', start: '2029-01-01', end: '2029-01-01', en: "New Year's Day", de: 'Neujahr', fr: "Jour de l'an" },
  { id: 'carn29', start: '2029-02-10', end: '2029-02-18', en: 'Carnival holiday', de: 'Karnevalsferien', fr: 'Congé de Carnaval' },
  { id: 'east29', start: '2029-03-31', end: '2029-04-15', en: 'Easter holiday', de: 'Osterferien', fr: 'Vacances de Pâques' },
  { id: 'lab29', start: '2029-05-01', end: '2029-05-01', en: 'Labour Day', de: 'Tag der Arbeit', fr: 'Fête du Travail' },
  { id: 'eu29', start: '2029-05-09', end: '2029-05-09', en: 'Europe Day', de: 'Europatag', fr: "Journée de l'Europe" },
  { id: 'asc29', start: '2029-05-10', end: '2029-05-10', en: 'Ascension Day', de: 'Christi Himmelfahrt', fr: 'Ascension' },
  { id: 'pent29', start: '2029-05-19', end: '2029-05-27', en: 'Pentecost holiday', de: 'Pfingstferien', fr: 'Congé de la Pentecôte' },
  { id: 'gd29', start: '2029-06-23', end: '2029-06-23', en: 'National Day', de: 'Nationalfeiertag', fr: 'Fête nationale' },
  { id: 'sum29', start: '2029-07-13', end: '2029-09-16', en: 'Summer holiday', de: 'Sommerferien', fr: "Vacances d'été" },
];

const holidayName = h => h[S.settings.language] || h.en || h.name || '';

function activeHolidays() {
  return HOLIDAYS.filter(h => !(h.fundOnly && S.settings.schoolType !== 'fundamental'));
}
