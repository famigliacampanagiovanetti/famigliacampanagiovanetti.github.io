# Piano: albero genealogico "famigliacampanagiovanetti"

## Requisiti (dalle tue risposte)
- Decine di persone, più generazioni; coniugi e parenti acquisiti inclusi.
- Dati: nome, cognome, foto (con o senza didascalia), nascita, morte, testo libero, documenti PDF/scansioni fino a 5 MB.
- Albero classico (discendenti verso il basso), scorrevole, popup al clic, parenti di primo grado adiacenti.
- Italiano + inglese, adatto allo smartphone.
- Pubblico. Viventi: nome e anno visibili, documenti nascosti e raggiungibili solo da un link riservato.
- Modifiche future: tu ora, poi figli e nipoti. Backup e amministratore.

## Scelta tecnica (la più economica e flessibile)
**Fase 1: sito statico su GitHub Pages**, indirizzo gratuito `https://<utente>.github.io/famigliacampanagiovanetti`.
- Nessun server: costo zero, niente da mantenere, velocissimo.
- I dati stanno in un file `data/famiglia.json`, le foto in `media/`, i documenti in `docs/`.
- **Backup**: ogni modifica pubblicata è salvata nella cronologia di GitHub; in più uno script crea uno ZIP datato in locale.
- **Amministratore**: tu, proprietario del repository. Altri si aggiungono come collaboratori.

**Fase 2 (solo se i parenti non vogliono usare GitHub):** si aggiunge un backend gratuito con login (es. Supabase) per far modificare dal browser. L'albero resta identico, cambia solo dove stanno i dati. Attenzione: il piano gratuito di Supabase mette in pausa i progetti inattivi, quindi servirebbe un piccolo controllo periodico.

**Dominio proprio più avanti:** circa 10-15 € all'anno, si collega a GitHub Pages senza rifare nulla (es. `famigliacampanagiovanetti.it`).

## Come si inseriscono persone, legami e foto (semplicità)
Una pagina `admin.html` con modulo guidato:
1. "Aggiungi persona": nome, cognome, date, note, trascina la foto e i documenti (ridimensionati in automatico, controllo dei 5 MB).
2. "Collega": scegli una persona e premi **+ Genitore / + Figlio / + Coniuge**; il legame si crea da solo.
3. "Salva": scarica il file aggiornato o, con il token GitHub, pubblica direttamente.
Tu mi mandi testi e foto, io le carico nella prima versione.

## Relazioni disponibili nel modulo
Nel file dei dati si salvano solo genitore→figlio e coniuge. Le altre sono scorciatoie che creano i legami giusti:
- Genitore, figlio/figlia, coniuge.
- Fratello, sorella: stessi genitori della persona scelta.
- Fratello/sorella **di padre** o **di madre**: un solo genitore in comune. Nel sito non si usano le parole "fratellastro/sorellastra", per scelta della famiglia.
- Nonno, nonna: genitore di un genitore.
- Zio, zia: fratello o sorella di un genitore.
- Cugino, cugina: figlio/a di uno zio o di una zia.
- Nipote: il modulo chiede se è figlio/a di un figlio o di un fratello/sorella.
- Ogni persona si inserisce solo con "Aggiungi parente di…" (scelta una persona già presente e un tipo di relazione). Non esiste l'inserimento di una persona "libera"; la prima persona è la radice.
- Se si dichiara un parente lontano senza gli anelli intermedi, il modulo crea segnaposto tratteggiati; quando poi si inserisce la persona vera, il modulo chiede se è la stessa del segnaposto e li fonde. Un elenco "Da completare" mostra i segnaposto vuoti, e le relazioni contraddittorie sono segnalate prima di salvare.
- Se manca un anello (es. lo zio), il modulo propone di crearlo o di inserire un segnaposto da completare.
- Nel popup la relazione è mostrata calcolata (es. "Nonno materno", "Cugino di primo grado").

## Indirizzo del sito
Account GitHub `famigliacampanagiovanetti` e repository `famigliacampanagiovanetti.github.io`, quindi homepage `https://famigliacampanagiovanetti.github.io` (nome verificato libero il 17/12/2026).

## Privacy
- Viventi: sul sito pubblico solo nome e anno di nascita; niente date complete né documenti.
- Documenti dei viventi in una cartella con nome casuale, mostrati solo se si apre il link riservato (`?chiave=...`).
- Limite onesto: su un sito statico pubblico, il link riservato è una protezione "di cortesia", non una cassaforte. Per dati davvero sensibili serve il login della Fase 2.

## Interfaccia
- Albero classico con scorrimento e zoom (trascinamento e pizzico sul telefono), pulsante "centra su di me".
- Clic su una persona: popup con foto, date, note, documenti, link a genitori, figli e coniugi.
- Coniugi affiancati, fratelli sulla stessa riga, ricerca per nome, selettore IT/EN.

## Fasi di lavoro
1. **Struttura dati e albero** con persone di esempio (schema JSON, layout, popup).
2. **Pannello admin** (inserimento, legami, foto, documenti, validazione 5 MB).
3. **Italiano/inglese, smartphone, privacy dei viventi.**
4. **Backup** (script ZIP datato) e istruzioni per l'amministratore.
5. **Caricamento dei tuoi dati** reali e pubblicazione su GitHub Pages.
6. **Futuro:** dominio proprio, nuovi editori, eventuale Fase 2.

## Cose che mi servono da te per la Fase 5
- Un account GitHub (gratuito); se non c'è, ti guido nella creazione.
- I testi e le foto, anche in blocco, con chi è parente di chi.
- Conferma del nome pubblico del sito.
