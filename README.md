# Finanze personali

PWA privata per gestire conti, entrate e uscite personali e importare i movimenti esportati da Wallet di BudgetBakers o Trade Republic.

## Funzionalità

- gestione di più conti e calcolo del saldo;
- classificazione dei conti che contengono anche investimenti, con storico di acquisti e vendite separato dalla liquidità;
- registrazione di entrate e uscite, con tipo di pagamento facoltativo, e spostamento atomico di fondi tra conti;
- ricerca e filtri per conto, tipo, ambito classico/investimento e periodo;
- grafico di entrate e uscite con andamento annuale o giornaliero del mese;
- pianificazione di pagamenti e accrediti singoli o ricorrenti, con importo in euro e avvisi di scadenza;
- riepilogo mensile e distribuzione delle spese per categoria;
- importazione CSV Wallet e Trade Republic con anteprima e riconoscimento dei duplicati;
- esportazione e ripristino di un backup JSON completo;
- autenticazione Firebase Email/Password e archivio separato per utente;
- interfaccia responsive, tema chiaro e scuro e supporto PWA.

L'applicazione mantiene in ascolto realtime soltanto i 250 movimenti più recenti. All'accesso, lo storico precedente viene caricato progressivamente in pagine da 400 documenti; saldi e riepiloghi vengono mostrati soltanto al termine, così non vengono presentati totali parziali come definitivi.

## Requisiti

- Node.js `^20.19.0 || >=22.12.0`;
- un progetto Firebase con Authentication Email/Password e Cloud Firestore;
- le variabili `VITE_FIREBASE_*` indicate in `.env.example`.

## Avvio locale

```sh
npm install
npm run dev
```

Creare prima un file `.env` locale partendo da `.env.example`. Il file `.env` non deve essere versionato.

## Struttura dei dati

L'app utilizza un progetto Firebase dedicato e salva ogni dominio in una collezione indipendente:

```text
users/{uid}/financeAccounts/{accountId}
users/{uid}/financeTransactions/{transactionId}
users/{uid}/financeImports/{importId}
users/{uid}/financeSchedules/{scheduleId}
```

I movimenti vengono salvati come documenti separati. Gli importi sono negativi per le uscite e positivi per le entrate.

Le pagine principali sono separate dal coordinamento dell'app: Panoramica, Movimenti, Conti e Dati e backup hanno componenti dedicati. I moduli finanziari sono raccolti in `src/FinanceForms.jsx`, il rendering dei popup in `src/AppModals.jsx`, mentre valori oscurabili e stati condivisi restano in `src/Ui.jsx`. La sincronizzazione Firestore, le operazioni sui movimenti, le pianificazioni e il ciclo di aggiornamento PWA sono isolati in hook sotto `src/hooks`.

I backup correnti usano lo schema 2 con checksum SHA-256. I file dello schema 1 vengono migrati in memoria durante la lettura; i file dello schema corrente con checksum non corrispondente vengono rifiutati. Il ripristino scrive progressivamente batch da 250 operazioni, conservando nello stesso batch le coppie di trasferimento.

Gli errori Firestore distinguono rete, sessione, permessi, dati non validi e conflitti. Gli errori operativi restano visibili finché non vengono chiusi e, quando l'operazione è ripetibile, offrono `Riprova` senza chiudere il modulo o generare un nuovo identificatore. Un registro tecnico locale conserva soltanto data, codice e contesto dell'errore, senza importi o contenuti finanziari.

L'azione `Sposta fondi` crea atomicamente un'uscita sul conto di origine e un'entrata di pari importo sul conto di destinazione. I due documenti condividono `transferId`; modifica, duplicazione ed eliminazione gestiscono l'intera coppia. È possibile indicare il tipo di pagamento e lasciare l'uscita da contabilizzare: in questo caso l'entrata è subito disponibile, mentre il conto di origine mostra separatamente saldo contabilizzato e saldo previsto. Questi movimenti restano esclusi dai totali complessivi di entrate e uscite.

Il tipo di pagamento può essere omesso oppure scelto tra contanti, carta di debito, carta di credito, bonifico bancario, voucher, pagamento mobile e pagamento web. Un movimento manuale può essere lasciato da contabilizzare: resta visibile nell'archivio e nel saldo previsto, ma non modifica il saldo contabilizzato finché non viene confermato. La scelta del pagamento è disponibile anche quando si registra il movimento effettivo da una pianificazione.

La pagina Movimenti distingue le operazioni classiche da acquisti e vendite di investimento, partendo dal filtro `Classici`. Il grafico si apre sull'anno da desktop e sul mese da mobile, resta commutabile manualmente e rispetta ricerca, conto, tipo e ambito selezionati. Nei riepiloghi generali i trasferimenti patrimoniali sono esclusi; selezionando il solo ambito Investimenti vengono invece rappresentati acquisti e vendite.

Un conto può mantenere il proprio tipo bancario ed essere contemporaneamente marcato come investimento. Il saldo del conto rappresenta la liquidità; acquisti e vendite determinano invece il capitale netto storico investito. Nel dettaglio del conto, un grafico a colonne confronta acquisti e vendite per prodotto e mostra il relativo capitale netto. Le quotazioni di mercato e le plus/minusvalenze non realizzate non vengono gestite dall'app.

Le pianificazioni supportano uscite e entrate con importo in euro, eventi singoli e ricorrenze giornaliere, settimanali, mensili o annuali. L'intervallo è configurabile, per esempio ogni 2 settimane o ogni 2 anni; la serie può essere senza fine, terminare a una data oppure dopo un numero definito di eventi. La lista evidenzia importo e prossima scadenza per ciascun conto. Gli avvisi nell'interfaccia sono sempre disponibili; le notifiche di sistema vengono mostrate quando l'app è aperta o viene riaperta e il browser ha ricevuto il permesso. Da una scadenza si può aprire un movimento precompilato: il salvataggio del movimento e il completamento della scadenza avvengono insieme. Resta disponibile anche il completamento senza creare un movimento.

La registrazione atomica riscrive anche la forma normalizzata della pianificazione, così le pianificazioni storiche prive dei campi introdotti successivamente possono essere completate senza essere rifiutate dalle regole Firestore.

Nei conti di investimento si possono configurare piani di accumulo mensili indicando uno o più giorni, per esempio il 2 e il 16. Il selettore dei giorni resta compatto e apre il calendario mensile soltanto al click. La gestione dei PAC si apre in un popup dal dettaglio del conto, accanto alla creazione di una nuova operazione. Ogni scadenza apre un acquisto precompilato; soltanto la conferma salva l'operazione nello storico investimenti e avanza il PAC alla data successiva. Nel dettaglio la tabella delle operazioni precede il grafico per prodotto.

Nei selettori e nelle viste, il conto denominato `Conto corrente postale` ha priorità; `Libretto postale` viene mostrato per ultimo. Gli altri conti sono ordinati alfabeticamente.

## Importazione Wallet

L'importatore accetta il CSV Wallet separato da punto e virgola con queste colonne:

```text
account;category;currency;amount;ref_currency_amount;type;payment_type;note;date;transfer;payee;labels
```

La data conserva il giorno riportato nel CSV senza conversioni di fuso orario. Gli identificatori deterministici rendono idempotente la reimportazione dello stesso archivio, mantenendo comunque distinti eventuali movimenti identici.

## Importazione Trade Republic

L'importatore riconosce il CSV ufficiale delle operazioni Trade Republic. Per ogni riga calcola il movimento netto sommando importo, commissione e imposta. Versamenti, prelievi, acquisti e vendite vengono classificati come trasferimenti patrimoniali, così modificano la liquidità senza alterare i totali di entrate e spese. Interessi accreditati, dividendi, bonus e rettifiche fiscali restano invece movimenti reali.

La reimportazione usa l'identificativo dell'operazione fornito da Trade Republic per ignorare i duplicati. Se non esiste un conto di destinazione, l'app può creare `Trade Republic` con saldo iniziale zero e classificazione `Conto titoli`. La pagina Investimenti presenta prima il riepilogo complessivo e una scheda per ciascun conto; selezionando un conto si apre il dettaglio con acquisti, vendite, liquidità e operazioni paginate da 10, 15 o 25 elementi. Ogni operazione può essere modificata, duplicata o eliminata; la duplicazione crea un nuovo movimento manuale senza riutilizzare l'identificativo d'importazione. Non tenta di ricostruire il valore corrente di mercato.

## Aggiornamenti PWA

Ogni build assegna al service worker un identificatore univoco, indipendente dalla versione in `package.json`, così ogni nuovo deploy può essere rilevato dal browser.

In produzione il service worker controlla la disponibilità di una nuova versione all'avvio, al ritorno nell'app e ogni ora. La nuova versione resta in attesa: l'avviso permette di scegliere `Più tardi` oppure `Aggiorna ora`, e impedisce l'aggiornamento mentre sono aperti moduli o anteprime di importazione. La pagina viene ricaricata soltanto dopo la conferma e l'attivazione effettiva del nuovo service worker.

## Backup e ripristino

La pagina `Dati e backup` esporta conti, movimenti, pianificazioni e storico delle importazioni in un unico file JSON. Il formato dichiara separatamente `schemaVersion` e la versione dell'app che ha creato il file; lo schema 2 include un checksum SHA-256 e i backup precedenti con schema o `version: 1` vengono migrati in memoria. Prima del ripristino vengono verificati integrità e contenuto, compresi identificatori, riferimenti ai conti e coppie dei trasferimenti.

La modalità `Unisci` conserva l'archivio corrente e aggiunge soltanto gli elementi il cui ID non è già presente. Le coppie dei trasferimenti vengono sempre scritte o ignorate insieme; una coppia già presente solo in parte blocca l'unione. La modalità `Sostituisci tutto` scarica automaticamente un backup di sicurezza dell'archivio corrente, quindi ricrea l'archivio dal file selezionato e richiede di digitare esplicitamente `SOSTITUISCI`. Durante il ripristino viene mostrata la fase corrente e la percentuale di avanzamento.

## Verifiche

```sh
npm test
npm run test:emulator
npm run test:e2e
npm run build
git diff --check
```

I test Emulator avviano soltanto Firestore locale con il project ID fittizio `finanze-personali-backup-test`; non pubblicano regole né scrivono dati sul progetto Firebase reale. Gli end-to-end usano Chrome e una configurazione Vite isolata con autenticazione e repository in memoria: coprono accesso, movimenti, trasferimenti, retry, pianificazioni, backup, focus, controlli WCAG e viewport mobile senza accedere a Firebase.

## Pubblicazione

Le regole Firestore e il frontend vengono pubblicati separatamente:

```sh
npx firebase-tools use
npx firebase-tools deploy --only firestore:rules

npm run build
npx wrangler deploy
```

Prima di ogni pubblicazione verificare il progetto Firebase e l'account Cloudflare selezionati. Non includere `.env`, dati finanziari reali o file CSV nel repository.
