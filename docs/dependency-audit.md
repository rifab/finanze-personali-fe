# Verifica delle dipendenze

Verifica eseguita il 9 dicembre 2026 con `npm audit`.

## Risultato

- Dipendenze incluse nel frontend (`npm audit --omit=dev`): **0 vulnerabilità**.
- Toolchain di sviluppo: **19 segnalazioni**, di cui 15 moderate e 4 alte.
- Nessuna vulnerabilità critica.

Le segnalazioni non entrano nel bundle distribuito dal frontend. Le due radici dirette interessate sono:

- `firebase-tools@15.38.1`, che porta segnalazioni tramite CLI, emulatori, archiviazione e librerie Google (`tar`, `glob`, `archiver`, `gaxios`, `@google-cloud/pubsub` e dipendenze collegate);
- `wrangler@4.151.0`, che porta le segnalazioni alte di `miniflare` e `ws`.

`jsdom`, usato soltanto dai test, condivide una versione di `ws` segnalata nella toolchain ma non viene caricato dall’applicazione.

## Decisione

Non è stato eseguito `npm audit fix --force`:

- per `firebase-tools` npm propone anche un passaggio incompatibile alla `13.11.2`, che sarebbe un downgrade della CLI;
- per Wrangler npm propone la `4.172.1`, ma il progetto deve restare bloccato esattamente alla `4.151.0` finché l’incompatibilità con `cloudflare` non sarà risolta a monte;
- gli aggiornamenti automatici compatibili delle sole dipendenze transitive non eliminerebbero tutte le catene segnalate e richiedono un collaudo separato della toolchain.

## Controlli periodici

```bash
npm run audit:prod
npm run audit:dev
```

La priorità è mantenere a zero `audit:prod`. Le segnalazioni di sviluppo vanno rivalutate quando sarà possibile aggiornare Wrangler oppure quando Firebase pubblicherà una CLI con catene transitive corrette.
