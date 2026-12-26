# Cyklus

Webová aplikace pro iPhone na sledování cyklu s importem z Flo. Data zůstávají v telefonu, aplikace nic nikam neposílá.

- `engine.js` – výpočet cyklu (bez vzhledu, použitelný i v nativní aplikaci)
- `flo.js` – čtení exportu z Flo (JSON i ZIP s heslem)
- `app.js`, `style.css`, `index.html` – obrazovky
- `sw.js` – běh offline; **při každé změně souborů zvyš číslo v `CACHE`**
- `vendor/zip.min.js` – zip.js 2.7.60 (BSD-3-Clause)

Testy: `node --test`

Nasazení: nahraj obsah složky na libovolný statický hosting s HTTPS. Nic se nesestavuje.
Adresu pak neměň: data jsou v telefonu vázaná na ni.
