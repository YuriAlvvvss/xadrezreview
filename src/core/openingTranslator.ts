/**
 * Tradução leve e determinística dos nomes mais comuns de aberturas ECO
 * (provenientes do lichess-org/chess-openings) para PT-BR, preservando
 * nomes próprios e subvariantes técnicas sem traduções literais artificiais.
 */

const FAMILY_TRANSLATIONS: Record<string, string> = {
  'Sicilian Defense': 'Defesa Siciliana',
  'Ruy Lopez': 'Abertura Espanhola (Ruy López)',
  'French Defense': 'Defesa Francesa',
  "Queen's Gambit": 'Gambito da Dama',
  "Queen's Gambit Declined": 'Gambito da Dama Recusado',
  "Queen's Gambit Accepted": 'Gambito da Dama Aceito',
  'Italian Game': 'Abertura Italiana',
  'English Opening': 'Abertura Inglesa',
  "King's Gambit": 'Gambito do Rei',
  "King's Gambit Accepted": 'Gambito do Rei Aceito',
  "King's Gambit Declined": 'Gambito do Rei Recusado',
  "King's Indian Defense": 'Defesa Índia do Rei',
  "King's Indian Attack": 'Ataque Índio do Rei',
  'Caro-Kann Defense': 'Defesa Caro-Kann',
  'Nimzo-Indian Defense': 'Defesa Nimzoíndia',
  "Queen's Pawn Game": 'Abertura do Peão da Dama',
  "King's Pawn Game": 'Abertura do Peão do Rei',
  "King's Knight Opening": 'Abertura do Cavalo do Rei',
  'Semi-Slav Defense': 'Defesa Semieslava',
  'Slav Defense': 'Defesa Eslava',
  'Dutch Defense': 'Defesa Holandesa',
  'Benoni Defense': 'Defesa Benoni',
  'Old Benoni': 'Defesa Benoni Antiga',
  'Grünfeld Defense': 'Defesa Grünfeld',
  'Neo-Grünfeld Defense': 'Defesa Neo-Grünfeld',
  "Queen's Indian Defense": 'Defesa Índia da Dama',
  'Alekhine Defense': 'Defesa Alekhine',
  'Scotch Game': 'Abertura Escocesa',
  'Indian Defense': 'Defesa Índia',
  'Old Indian Defense': 'Defesa Índia Antiga',
  'East Indian Defense': 'Defesa Índia Oriental',
  "Petrov's Defense": 'Defesa Petrov',
  'Russian Game': 'Defesa Petrov',
  'Four Knights Game': 'Abertura dos Quatro Cavalos',
  'Three Knights Opening': 'Abertura dos Três Cavalos',
  'Zukertort Opening': 'Abertura Zukertort',
  'Scandinavian Defense': 'Defesa Escandinava',
  'Philidor Defense': 'Defesa Philidor',
  'Nimzowitsch Defense': 'Defesa Nimzowitsch',
  'Réti Opening': 'Abertura Réti',
  'Vienna Game': 'Abertura Vienense',
  'Vienna Gambit': 'Gambito Vienense',
  "Bishop's Opening": 'Abertura do Bispo',
  'Modern Defense': 'Defesa Moderna',
  'Van Geet Opening': 'Abertura Van Geet',
  'Pterodactyl Defense': 'Defesa Pterodáctilo',
  'Catalan Opening': 'Abertura Catalã',
  'Pirc Defense': 'Defesa Pirc',
  'Bird Opening': 'Abertura Bird',
  'Tarrasch Defense': 'Defesa Tarrasch',
  'Polish Opening': 'Abertura Polonesa',
  'Blackmar-Diemer Gambit': 'Gambito Blackmar-Diemer',
  'Blackmar-Diemer Gambit Accepted': 'Gambito Blackmar-Diemer Aceito',
  'Blackmar-Diemer Gambit Declined': 'Gambito Blackmar-Diemer Recusado',
  'Bogo-Indian Defense': 'Defesa Bogo-Índia',
  'Grob Opening': 'Abertura Grob',
  'London System': 'Sistema Londres',
  'Center Game': 'Abertura do Centro',
  'Danish Gambit': 'Gambito Dinamarquês',
  'Danish Gambit Accepted': 'Gambito Dinamarquês Aceito',
  'Danish Gambit Declined': 'Gambito Dinamarquês Recusado',
  'Ponziani Opening': 'Abertura Ponziani',
  'Trompowsky Attack': 'Ataque Trompowsky',
  'Torre Attack': 'Ataque Torre',
  'Colle System': 'Sistema Colle',
  'Evans Gambit': 'Gambito Evans',
  'Budapest Defense': 'Defesa Budapeste',
  'Owen Defense': 'Defesa Owen',
  'Englund Gambit': 'Gambito Englund',
  'Englund Gambit Declined': 'Gambito Englund Recusado',
  'Latvian Gambit': 'Gambito Letão',
  'Elephant Gambit': 'Gambito do Elefante',
  'Benko Gambit': 'Gambito Benko',
  'Benko Gambit Accepted': 'Gambito Benko Aceito',
  'Benko Gambit Declined': 'Gambito Benko Recusado',
  'Nimzo-Larsen Attack': 'Ataque Nimzo-Larsen',
  'Hungarian Opening': 'Abertura Húngara',
  'Barnes Opening': 'Abertura Barnes',
  'Mieses Opening': 'Abertura Mieses',
  "Van't Kruijs Opening": "Abertura Van't Kruijs",
  'Horwitz Defense': 'Defesa Horwitz',
  'Wade Defense': 'Defesa Wade',
  'Czech Defense': 'Defesa Tcheca',
  'St. George Defense': 'Defesa St. George',
  'Wayward Queen Attack': 'Ataque da Dama Precoce',
  'Rapport-Jobava System': 'Sistema Jobava-Londres',
  'Richter-Veresov Attack': 'Ataque Richter-Veresov',
  'Blumenfeld Countergambit': 'Contragambito Blumenfeld',
  'Mexican Defense': 'Defesa Mexicana',
  'Chigorin Defense': 'Defesa Chigorin',
  'Baltic Defense': 'Defesa Báltica',
  'Austrian Defense': 'Defesa Austríaca',
  'Kangaroo Defense': 'Defesa Canguru',
  'Gunderam Defense': 'Defesa Gunderam',
  'Damiano Defense': 'Defesa Damiano',
  'Portuguese Opening': 'Abertura Portuguesa',
  'Saragossa Opening': 'Abertura Saragoça',
  'Anderssen Opening': 'Abertura Anderssen',
  'Ware Opening': 'Abertura Ware',
  'Sodium Attack': 'Ataque do Sódio',
  'Amar Opening': 'Abertura Amar',
  'Clemenz Opening': 'Abertura Clemenz',
  'Kadas Opening': 'Abertura Kadas',
  'Global Opening': 'Abertura Global',
};

const SEGMENT_TRANSLATIONS: Record<string, string> = {
  'Main Line': 'Linha Principal',
  'Exchange Variation': 'Variante das Trocas',
  'Advance Variation': 'Variante do Avanço',
  'Classical Variation': 'Variante Clássica',
  'Classical Defense': 'Defesa Clássica',
  'Closed Variation': 'Variante Fechada',
  'Open Variation': 'Variante Aberta',
  'Modern Variation': 'Variante Moderna',
  'Normal Variation': 'Variante Normal',
  'Symmetrical Variation': 'Variante Simétrica',
  'Fianchetto Variation': 'Variante do Fianchetto',
  'Dragon Variation': 'Variante do Dragão',
  'Accelerated Dragon': 'Dragão Acelerado',
  'Hyperaccelerated Dragon': 'Dragão Hiperacelerado',
  'Two Knights Defense': 'Defesa dos Dois Cavalos',
  'Two Knights Variation': 'Variante dos Dois Cavalos',
  'Three Knights Variation': 'Variante dos Três Cavalos',
  'Four Knights Variation': 'Variante dos Quatro Cavalos',
  "King's Knight Variation": 'Variante do Cavalo do Rei',
  "King's Indian Formation": 'Formação Índia do Rei',
  'Anglo-Indian Defense': 'Defesa Anglo-Índia',
  'Four Pawns Attack': 'Ataque dos Quatro Peões',
  'English Attack': 'Ataque Inglês',
  'Yugoslav Attack': 'Ataque Iugoslavo',
  'Marshall Attack': 'Ataque Marshall',
  'Austrian Attack': 'Ataque Austríaco',
  'Bayonet Attack': 'Ataque da Baioneta',
  'Fried Liver Attack': 'Ataque Fegatello',
  'Orthodox Defense': 'Defesa Ortodoxa',
  'Berlin Defense': 'Defesa Berlim',
  'Morphy Defense': 'Defesa Morphy',
  'Closed': 'Fechada',
  'Open': 'Aberta',
  'Classical': 'Clássica',
  'Modern': 'Moderna',
  'Accepted': 'Aceito',
  'Declined': 'Recusado',
  'Deferred': 'Diferida',
  'Reversed': 'Invertida',
  'Smith-Morra Gambit': 'Gambito Smith-Morra',
  'Evans Gambit': 'Gambito Evans',
  'Scotch Gambit': 'Gambito Escocês',
  'Stafford Gambit': 'Gambito Stafford',
  'Halloween Gambit': 'Gambito Halloween',
  'Wing Gambit': 'Gambito da Ala',
  'Queenless Middlegame': 'Meio-jogo sem Damas',
  "Fool's Mate": 'Mate do Louco',
};

const SINGLE_WORD_SUFFIX_PATTERNS: Array<[RegExp, string]> = [
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+Variation$/, 'Variante $1'],
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+Defense$/, 'Defesa $1'],
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+Gambit$/, 'Gambito $1'],
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+Attack$/, 'Ataque $1'],
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+System$/, 'Sistema $1'],
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+Countergambit$/, 'Contragambito $1'],
  [/^([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+)\s+Opening$/, 'Abertura $1'],
];

function translateSegment(segment: string): string {
  const trimmed = segment.trim();
  if (!trimmed) return trimmed;

  const exact = SEGMENT_TRANSLATIONS[trimmed] ?? FAMILY_TRANSLATIONS[trimmed];
  if (exact) return exact;

  for (const [pattern, replacement] of SINGLE_WORD_SUFFIX_PATTERNS) {
    if (pattern.test(trimmed)) {
      return trimmed.replace(pattern, replacement);
    }
  }

  return trimmed;
}

/**
 * Converte um nome de abertura ECO (ex.: "Sicilian Defense: Najdorf Variation, English Attack")
 * para uma forma natural em PT-BR ("Defesa Siciliana: Variante Najdorf, Ataque Inglês").
 */
export function translateOpeningName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return trimmed;

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx === -1) {
    return translateSegment(trimmed);
  }

  const familyRaw = trimmed.slice(0, colonIdx).trim();
  const restRaw = trimmed.slice(colonIdx + 1).trim();

  const translatedFamily = FAMILY_TRANSLATIONS[familyRaw] ?? translateSegment(familyRaw);
  if (!restRaw) return translatedFamily;

  const translatedSubparts = restRaw
    .split(',')
    .map((part) => translateSegment(part))
    .join(', ');

  return `${translatedFamily}: ${translatedSubparts}`;
}
