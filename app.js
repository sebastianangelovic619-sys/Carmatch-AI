diff --git a/app.js b/app.js
--- a/app.js
+++ b/app.js
@@ -5,2 +5,2 @@
-   CARMATCH AI - FRONTEND v21
-   - Kompatibilita s api/search.js v29
+   CARMATCH AI - FRONTEND v22
+   - Kompatibilita s api/search.js v55
@@ -20,4 +20,5 @@
 const MAX_FILTER_TEXT = 500;
 const MAX_IMAGES_PER_CAR = 8;
 const IMAGE_SEARCH_TIMEOUT = 9000;
-const API_TIMEOUT = 70000;
+// Backend v55 má vlastný 240-sekundový rozpočet; klient musí počkať dlhšie.
+const API_TIMEOUT = 280000;
@@ -1035,19 +1035,3 @@
-  /* ==========================================================
-     NOVÉ: POVINNÁ FOTOGRAFIA A ZDROJ PRE VŠETKY 3 AUTÁ
-     ========================================================== */
-
-  const missingPhoto = result.cars.findIndex(car => {
-    return imageUrls(car).length === 0 || !sourceUrl(car);
-  });
-
-  if (missingPhoto !== -1) {
-    throw Object.assign(
-      new Error(
-        `Server nevrátil fotografiu so zdrojom pre vozidlo č. ${missingPhoto + 1}. Výsledky bez troch fotografií sa nezobrazia.`
-      ),
-      {
-        code: "MISSING_PHOTO",
-        payload: data
-      }
-    );
-  }
+  // Fotografia je nepovinná; chýbajúca fotografia nesmie zrušiť
+  // tri inak overené vozidlá. renderImage() ukáže placeholder a
+  // fillMissingImage() skúsi klientsky Wikimedia fallback.
 
