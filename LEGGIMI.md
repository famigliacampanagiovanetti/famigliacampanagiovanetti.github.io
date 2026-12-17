# Albero genealogico Campana Giovanetti – istruzioni

Sito: https://famigliacampanagiovanetti.github.io
Modifica: https://famigliacampanagiovanetti.github.io/admin.html

## 1. Pubblicare il sito la prima volta
1. Apri il repository `famigliacampanagiovanetti.github.io` su GitHub.
2. **Add file → Upload files**.
3. Dal PC trascina **il contenuto** della cartella `C:\repo` (le cartelle `css`, `js`, `data` e i file `index.html`, `admin.html`, `LEGGIMI.md`, `PIANO.md`). Non trascinare la cartella `C:\repo` stessa.
4. In fondo premi **Commit changes**.
5. Dopo uno o due minuti il sito è online.

## 2. Creare il token (serve per salvare dal modulo)
1. GitHub → clic sulla tua foto in alto a destra → **Settings**.
2. In basso a sinistra **Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
3. Nome: `albero`. Scadenza: 1 anno (poi se ne crea un altro).
4. **Repository access → Only select repositories** e scegli `famigliacampanagiovanetti.github.io`.
5. **Permissions → Repository permissions → Contents: Read and write**.
6. **Generate token** e copia subito il codice (`github_pat_…`): GitHub lo mostra una sola volta.
7. Nel modulo di modifica incollalo e premi **Connetti**.

Per figli e nipoti: ognuno crea il proprio account GitHub gratuito, tu lo aggiungi in **Settings → Collaborators** del repository, ed è lui a creare il proprio token come sopra.

## 3. Aggiungere persone
- Si parte dalla persona scelta nell'elenco e si usa **+ Genitore / Figlio / Coniuge / Fratello / Nonno / Zio / Cugino / Nipote**.
- Per le parentele lontane il modulo crea dei **segnaposto** tratteggiati; quando poi inserisci la persona vera ti propone di completare il segnaposto.
- **Salva su GitHub** pubblica tutto. Si può tornare indietro con **Annulla** finché non hai salvato.

## 4. Privacy
- I **viventi**: sul sito pubblico si vedono nome, cognome, anno di nascita e foto. Date complete, luogo, note e documenti sono cifrati.
- Il **link riservato** (pulsante "Link riservato") fa vedere anche quei dati. Mandalo solo a chi vuoi.
- **Conserva il link riservato**: se lo perdi i dati cifrati non si recuperano. Tienilo anche insieme al backup.
- Quando una persona viene segnata come deceduta, i suoi dati e documenti diventano pubblici al salvataggio successivo.
- Le **foto** sono pubbliche anche per i viventi.

## 5. Backup
- Pulsante **Backup ZIP** nel modulo: scarica dati, foto e documenti. Fallo ogni tanto e dopo grosse modifiche.
- Inoltre GitHub conserva la cronologia di ogni modifica (scheda **Commits** del repository).

## 6. Provare in locale
Il pulsante "Solo prova (senza GitHub)" apre il modulo senza collegarsi. Serve per esercitarsi: non salva su GitHub.

## 7. Dominio proprio (più avanti)
Si compra un dominio (es. `famigliacampanagiovanetti.it`) e si collega in **Settings → Pages → Custom domain**.
