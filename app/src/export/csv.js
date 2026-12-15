(function () {
  'use strict';
  window.GR = window.GR || {};
  const { ergebnisAbstimmung, istBeschlussTop } = GR.models;

  function esc(v) {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[";\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  // Unterpunkte als lesbaren Text — für Sicherung und Tabellenexport, wo eine
  // verschachtelte Struktur nichts nützt. Nummern wie im Protokoll.
  function unterpunkteText(top) {
    const liste = GR.models.unterpunkteVon(top);
    if (!liste.length) return '';
    return liste.map((up, i) => {
      const kopf = `${GR.models.unterpunktNummer(top, i)} ${(up.titel || '').trim()}`.trim();
      const text = (up.text || '').trim();
      return text ? `${kopf}\n${text}` : kopf;
    }).join('\n\n');
  }

  function buildCsv(sitzung) {
    const header = ['Sitzungsdatum', 'Bereich', 'TOP-Nr', 'Titel', 'Art', 'Beschlussvorlage', 'Ja', 'Nein', 'Enthaltung', 'Ergebnis', 'Bemerkungen', 'Unterpunkte'];
    const lines = [header.join(';')];
    for (const t of GR.models.topsInReihenfolge(sitzung)) {
      const a = t.abstimmung || {};
      const row = [
        sitzung.datum,
        t.bereich === 'oeffentlich' ? 'öffentlich' : 'nicht-öffentlich',
        t.nummer,
        t.titel,
        istBeschlussTop(t) ? 'Beschlussfassung' : 'Beratung',
        t.beschlussvorlage,
        a.durchgefuehrt ? a.ja : '',
        a.durchgefuehrt ? a.nein : '',
        a.durchgefuehrt ? a.enthaltung : '',
        ergebnisAbstimmung(a),
        t.bemerkungen,
        unterpunkteText(t),
      ].map(esc);
      lines.push(row.join(';'));
    }
    return lines.join('\r\n');
  }

  GR.csv = { buildCsv };
})();
