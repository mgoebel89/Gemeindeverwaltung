(function () {
  'use strict';
  window.GR = window.GR || {};
  const { store } = GR;
  const { el, toast, confirmDialog } = GR.ui;
  const { emptyTop, fullName } = GR.models;

  // Welche TOP-Vorschauen sind aufgeklappt? Bewusst AUSSERHALB von
  // renderVorbereitung: die Ansicht baut sich bei jeder Strukturänderung
  // komplett neu auf (TOP verschieben, Unterpunkt anlegen). Läge der Zustand
  // innen, klappte die Vorschau bei jedem dieser Handgriffe wieder zu.
  const offeneVorschau = new Set();

  function renderVorbereitung(mount, sitzungId) {
    let sitzung = store.getSitzung(sitzungId);
    if (!sitzung) {
      mount.appendChild(el('div', { class: 'card' }, [
        el('h2', {}, 'Sitzung nicht gefunden'),
        el('a', { href: '#/sitzungen' }, 'Zu den Sitzungen'),
      ]));
      return;
    }

    const mitglieder = store.listMitglieder().filter(m => m.aktiv);

    const save = () => store.saveSitzung(sitzung);

    const renumber = () => {
      let n = 1;
      for (const t of sitzung.tops.filter(x => x.bereich === 'oeffentlich')) t.nummer = n++;
      n = 1;
      for (const t of sitzung.tops.filter(x => x.bereich === 'nicht_oeffentlich')) t.nummer = n++;
    };

    const rerender = () => {
      mount.innerHTML = '';
      renderVorbereitung(mount, sitzungId);
    };

    const datumInput = el('input', { type: 'date', value: sitzung.datum });
    datumInput.onchange = e => { sitzung.datum = e.target.value; save(); };

    const leiterSelect = el('select', {});
    const schriftSelect = el('select', {});
    for (const sel of [leiterSelect, schriftSelect]) sel.appendChild(el('option', { value: '' }, '— bitte wählen —'));
    for (const m of mitglieder) {
      const label = `${fullName(m)} — ${m.funktion}`;
      leiterSelect.appendChild(el('option', { value: m.id, selected: m.id === sitzung.sitzungsleitungId }, label));
      schriftSelect.appendChild(el('option', { value: m.id, selected: m.id === sitzung.schriftfuehrerId }, label));
    }
    leiterSelect.onchange = e => { sitzung.sitzungsleitungId = e.target.value; save(); };
    schriftSelect.onchange = e => { sitzung.schriftfuehrerId = e.target.value; save(); };

    const gaesteInput = el('textarea', { placeholder: 'Namen der Gäste (z. B. Bürger, Pressevertreter)' });
    gaesteInput.value = sitzung.gaeste;
    gaesteInput.oninput = e => { sitzung.gaeste = e.target.value; save(); };

    // Reihenfolge der Teile: Wer nicht-öffentlich beginnt, setzt hier den Haken.
    // Die TOPs behalten ihren Teil und ihre Nummer — nur die Reihenfolge der
    // beiden Teile dreht sich (hier, in der Live-Sitzung und im Protokoll-PDF).
    const zuerstCb = el('input', { type: 'checkbox', checked: !!sitzung.nichtOeffentlichZuerst });
    zuerstCb.onchange = e => { sitzung.nichtOeffentlichZuerst = e.target.checked; save(); rerender(); };
    const reihenfolgeFeld = el('div', { style: 'margin-top:10px' }, [
      el('label', { style: 'display:flex; align-items:center; gap:6px; cursor:pointer' }, [
        zuerstCb, 'Sitzung beginnt mit dem nicht-öffentlichen Teil',
      ]),
      el('p', { class: 'help', style: 'margin:2px 0 0' }, sitzung.nichtOeffentlichZuerst
        ? 'Reihenfolge: erst nicht-öffentlich, dann öffentlich.'
        : 'Reihenfolge: erst öffentlich, dann nicht-öffentlich (Regelfall).'),
    ]);

    const kopfCard = el('div', { class: 'card' }, [
      el('h2', {}, 'Sitzungs-Kopfdaten'),
      el('div', { class: 'grid-3' }, [
        el('div', {}, [el('label', {}, 'Datum'), datumInput]),
        el('div', {}, [el('label', {}, 'Sitzungsleitung'), leiterSelect]),
        el('div', {}, [el('label', {}, 'Schriftführer'), schriftSelect]),
      ]),
      mitglieder.length === 0
        ? el('p', { class: 'help' }, 'Tipp: Legen Sie zuerst unter „Stammdaten" Ratsmitglieder an.')
        : el('p', { class: 'help' }, 'Die Anwesenheit der Ratsmitglieder wird erst zu Beginn der Live-Sitzung erfasst.'),
      el('div', {}, [el('label', {}, 'Gäste'), gaesteInput]),
      reihenfolgeFeld,
    ]);

    function topCard(top) {
      // Die Vorschau hängt an Titel und Text und muss beim Tippen mitlaufen —
      // `save()` allein zeichnet nichts neu.
      const v = GR.unterpunkte.vorschauFeld(top, { offen: offeneVorschau.has(top.id) });
      const speichern = () => { save(); v.aktualisieren(); };

      const titelI = el('input', { type: 'text', value: top.titel, placeholder: 'TOP-Titel' });
      titelI.oninput = e => { top.titel = e.target.value; speichern(); };
      const vorlageT = el('textarea', {
        placeholder: GR.unterpunkte.beschluss(top)
          ? 'Beschlussvorlage (kann hier vorbereitet werden)'
          : 'Beratungstext — bei mehreren Themen die Unterpunkte darunter benutzen',
      });
      vorlageT.value = top.beschlussvorlage;
      vorlageT.oninput = e => { top.beschlussvorlage = e.target.value; speichern(); };

      const moveUp = () => {
        const sameBereich = sitzung.tops.filter(t => t.bereich === top.bereich);
        const idx = sameBereich.indexOf(top);
        if (idx <= 0) return;
        const other = sameBereich[idx - 1];
        const ai = sitzung.tops.indexOf(top), bi = sitzung.tops.indexOf(other);
        [sitzung.tops[ai], sitzung.tops[bi]] = [sitzung.tops[bi], sitzung.tops[ai]];
        renumber(); save(); rerender();
      };
      const moveDown = () => {
        const sameBereich = sitzung.tops.filter(t => t.bereich === top.bereich);
        const idx = sameBereich.indexOf(top);
        if (idx >= sameBereich.length - 1) return;
        const other = sameBereich[idx + 1];
        const ai = sitzung.tops.indexOf(top), bi = sitzung.tops.indexOf(other);
        [sitzung.tops[ai], sitzung.tops[bi]] = [sitzung.tops[bi], sitzung.tops[ai]];
        renumber(); save(); rerender();
      };
      const del = () => {
        if (!confirmDialog(`TOP ${top.nummer} „${top.titel || ''}" wirklich löschen?`)) return;
        sitzung.tops = sitzung.tops.filter(t => t.id !== top.id);
        renumber(); save(); rerender();
      };

      // Unterpunkte lassen sich schon in der Vorbereitung anlegen — was unter
      // „Verschiedenes" ansteht, weiß man oft vorher, und in der Sitzung kommt
      // dann nur noch das Ergebnis dazu.
      const unterpunkte = GR.unterpunkte.zeigen(top)
        ? GR.unterpunkte.editor(top, {
          onChange: speichern,
          onStruktur: () => { save(); rerender(); },
        })
        : null;

      // Die Art des Punkts ändert Beschriftung und Unterpunkt-Sichtbarkeit —
      // danach muss die Karte neu gebaut werden.
      const art = GR.unterpunkte.artWaehler(top, {
        onChange: () => { save(); rerender(); },
      });

      const vorschauBtn = el('button', {
        class: 'btn-sm' + (v.istOffen() ? ' btn-primary' : ''),
        title: 'Zeigt diesen TOP so, wie er im Protokoll erscheint',
        onClick: () => {
          const offen = v.umschalten();
          if (offen) offeneVorschau.add(top.id); else offeneVorschau.delete(top.id);
          vorschauBtn.className = 'btn-sm' + (offen ? ' btn-primary' : '');
        },
      }, 'Vorschau');

      return el('div', { class: 'card' }, [
        el('div', { class: 'toolbar' }, [
          el('strong', {}, `TOP ${top.nummer}`),
          el('div', { class: 'spacer' }),
          vorschauBtn,
          el('button', { class: 'btn-sm', onClick: moveUp }, '↑'),
          el('button', { class: 'btn-sm', onClick: moveDown }, '↓'),
          el('button', { class: 'btn-sm btn-danger', onClick: del }, 'Löschen'),
        ]),
        el('label', {}, 'Titel'),
        titelI,
        art,
        el('label', { style: 'margin-top:10px' }, GR.unterpunkte.textfeldLabel(top)),
        vorlageT,
        GR.unterpunkte.schreibhilfe(),
        unterpunkte,
        v.el,
      ].filter(Boolean));
    }

    function topBereichBlock(bereich, ueberschrift) {
      const liste = sitzung.tops.filter(t => t.bereich === bereich);
      const onAdd = () => {
        const nummer = (sitzung.tops.length ? Math.max(...sitzung.tops.map(t => t.nummer)) : 0) + 1;
        sitzung.tops.push(emptyTop(nummer, bereich));
        renumber(); save(); rerender();
      };
      return el('section', {}, [
        el('div', { class: 'toolbar' }, [
          el('h2', { style: 'margin:0' }, ueberschrift),
          el('div', { class: 'spacer' }),
          el('button', { onClick: onAdd }, '+ TOP hinzufügen'),
        ]),
        liste.length === 0
          ? el('div', { class: 'card empty' }, 'Noch keine TOPs angelegt.')
          : el('div', {}, liste.map(topCard)),
      ]);
    }

    mount.appendChild(el('div', { class: 'toolbar' }, [
      el('a', { href: '#/sitzungen', class: 'btn' }, '← Sitzungen'),
      el('h2', { style: 'margin:0' }, 'Sitzung vorbereiten'),
      el('div', { class: 'spacer' }),
      el('a', { href: `#/sitzung/live?id=${sitzung.id}`, class: 'btn btn-primary' }, 'Zur Live-Protokollierung →'),
    ]));
    mount.appendChild(kopfCard);
    if (GR.ui.renderAntraegeCard) mount.appendChild(GR.ui.renderAntraegeCard(sitzung, save));
    if (GR.ui.renderAttachmentsCard) mount.appendChild(GR.ui.renderAttachmentsCard(sitzung.id));
    if (GR.ui.renderPaperlessDocsSection) mount.appendChild(el('div', { class: 'card' }, [
      el('h3', { style: 'margin-top:0;' }, 'Sitzungsunterlagen (Paperless)'),
      el('p', { class: 'help' }, 'Bestehende Paperless-Dokumente mit dieser Sitzung verknüpfen (oder ein neues hochladen) – vermeidet doppelte Ablage. Erscheint nicht im Protokoll-PDF.'),
      GR.ui.renderPaperlessDocsSection(sitzung, save, { prefillTitle: 'Sitzungsunterlage ' + (sitzung.datum || '') }),
    ]));
    for (const bereich of GR.models.bereichReihenfolge(sitzung)) {
      mount.appendChild(topBereichBlock(bereich, GR.models.BEREICHE[bereich].titel));
    }
  }

  GR.views = GR.views || {};
  GR.views.renderVorbereitung = renderVorbereitung;
})();
