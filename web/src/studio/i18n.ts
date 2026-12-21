const strings = `
vcard|Añadir contacto|Add contact|Ajouter le contact|Kontakt hinzufügen
save|Guardar diseño|Save design|Enregistrer le design|Design speichern
saved|Diseño guardado|Design saved|Design enregistré|Design gespeichert
active|Diseño de la cuenta|Account design|Design du compte|Kontodesign
draft|Cambios sin guardar|Unsaved changes|Modifications non enregistrées|Ungespeicherte Änderungen
empty|Los datos no caben con este estilo. Prueba la versión clásica.|Data does not fit this style. Try the classic version.|Ce style ne convient pas à ces données. Essayez le style classique.|Daten zu groß für diesen Stil. Klassische Version testen.
private|Sube un PNG o JPG de hasta 3 MB. Solo al guardar el diseño se envía el logo reducido a tu cuenta.|Upload a PNG or JPG up to 3 MB. Only the resized logo is sent to your account when saving.|PNG ou JPG de 3 Mo max. Seul le logo réduit est envoyé lors de l’enregistrement.|PNG oder JPG bis 3 MB. Nur das verkleinerte Logo wird beim Speichern ans Konto gesendet.
dense|Elige un tamaño mayor para que los puntos se distingan.|Choose a larger size to separate the dots.|Augmentez la taille pour mieux distinguer les points.|Größere Ausgabe für besser erkennbare Punkte wählen.
reuse|Usar un diseño guardado|Use a saved design|Utiliser un design enregistré|Gespeichertes Design verwenden
only|Copia el estilo y el logo de otro código sin cambiar el contenido.|Copy another code’s style and logo without changing the content.|Copiez le style et le logo d’un autre code sans changer le contenu.|Stil und Logo eines anderen Codes übernehmen. Der Inhalt bleibt gleich.
noStyles|Guarda un diseño en otro QR para poder reutilizarlo aquí.|Save a design on another QR to reuse it here.|Enregistrez un design sur un autre QR pour le réutiliser ici.|Speichere ein Design für einen anderen QR-Code, um es hier zu verwenden.
conflict|El QR o su diseño cambió en otra pestaña. Tu borrador sigue aquí.|The QR or design changed in another tab. Your draft is still here.|Le QR ou le design a changé dans un autre onglet. Votre brouillon reste ici.|Der QR-Code oder sein Design wurde geändert. Dein Entwurf bleibt hier.
latest|Abrir versión actual|Open current version|Voir la version actuelle|Aktuelle Version öffnen
details|Volver a la ficha|Back to details|Retour à la fiche|Zurück zu Details
change|Editar contenido|Edit content|Modifier le contenu|Inhalt bearbeiten
destination|Destino actual|Current destination|Destination actuelle|Aktuelles Ziel
fixed|Puedes cambiar el destino sin modificar el enlace impreso ni las estadísticas.|Change the destination without changing the printed link or statistics.|Changez la destination en conservant le lien imprimé et les statistiques.|Das Ziel kann ohne Änderung des gedruckten Links und der Statistik geändert werden.
immutable|Editar los datos de un QR estático requiere imprimir una nueva imagen.|Changing static data requires a new print.|Modifier les données statiques nécessite une nouvelle impression.|Geänderte statische Daten müssen neu gedruckt werden.
staticHint|El diseño conserva los datos originales.|The design preserves the original data.|Le design conserve les données d’origine.|Das Design erhält die Originaldaten.
printHelp|Se descarga el código con su marco. El cartel es una simulación.|Downloads include the code and frame. The poster is a mockup.|Le fichier contient le code et son cadre. L’affiche est une simulation.|Die Datei enthält Code und Rahmen. Das Plakat ist eine Vorschau.
createDesign|Crear y diseñar|Create and design|Créer et personnaliser|Erstellen und gestalten
menu|Restaurante|Dining|Restaurant|Restaurant
music|Evento|Event|Événement|Event
wifi|Wi-Fi|Wi-Fi|Wi-Fi|WLAN
shop|Tienda|Retail|Boutique|Shop
card|Contacto|Contact|Contact|Kontakt
food|Ver la carta|View menu|Voir la carte|Zur Karte
admit|Ver programa|See lineup|Programme|Programm
connect|Conéctate|Connect|Se connecter|Verbinden
promo|Usar oferta|Get offer|Voir l’offre|Rabatt sichern
content|Contenido|Content|Contenu|Inhalt
design|Diseño|Design|Design|Design
download|Descarga|Export|Export|Export
dl|Descargar|Download|Télécharger|Herunterladen
back|Volver|Back|Retour|Zurück
dynamic|Dinámico|Dynamic|Dynamique|Dynamisch
static|Estático|Static|Statique|Statisch
undo|Deshacer|Undo|Annuler|Rückgängig
redo|Rehacer|Redo|Rétablir|Wiederholen
reset|Restablecer diseño|Reset design|Réinitialiser le design|Design zurücksetzen
presets|Plantillas|Templates|Modèles|Vorlagen
color|Color|Color|Couleur|Farbe
flat|Sólido|Solid|Uni|Einfarbig
gradient|Degradado|Gradient|Dégradé|Verlauf
ink|Código|Code|Code|Code
start|Inicio|Start|Début|Anfang
end|Fin|End|Fin|Ende
bg|Fondo|Background|Fond|Hintergrund
shape|Puntos y esquinas|Dots & corners|Points et angles|Punkte und Ecken
dots|Puntos|Dots|Points|Punkte
corners|Esquinas|Corners|Angles|Ecken
square|Cuadrado|Square|Carré|Eckig
soft|Suave|Soft|Arrondi|Abgerundet
round|Circular|Round|Rond|Rund
logo|Logotipo|Logo|Logo|Logo
none|Ninguno|None|Aucun|Ohne
brand|De marca|Brand|Marque|Marke
upload|Subir imagen|Upload image|Importer|Bild laden
frame|Marco y texto|Frame & text|Cadre et texte|Rahmen und Text
band|Banda|Banner|Bandeau|Band
outline|Borde|Outline|Contour|Rand
call|Llamada a la acción|Call to action|Appel à l’action|Aufruf
size|Tamaño|Size|Taille|Größe
preview|Vista previa|Preview|Aperçu|Vorschau
scene|En contexto|Mockup|En situation|Anwendung
zoom|Ampliar|Enlarge|Agrandir|Vergrößern
close|Cerrar|Close|Fermer|Schließen
scan|Lectura verificada|Scan verified|Lecture vérifiée|Lesbarkeit geprüft
warn|Revisar diseño|Check design|Design à vérifier|Design prüfen
wait|Comprobando…|Checking…|Vérification…|Prüfung läuft…
contrast|Contraste|Contrast|Contraste|Kontrast
margin|Margen|Margin|Marge|Rand
modules|módulos|modules|modules|Module
fix|Corregir|Fix design|Corriger|Korrigieren
pale|Contraste insuficiente. Oscurece el código o aclara el fondo.|Low contrast. Darken the code or lighten the background.|Contraste faible. Foncez le code ou éclaircissez le fond.|Zu wenig Kontrast. Code abdunkeln oder Hintergrund aufhellen.
large|El logo cubre demasiados puntos. Redúcelo al 20 % o menos.|The logo hides too many dots. Reduce it to 20% or less.|Le logo masque trop de points. Réduisez-le à 20 % ou moins.|Das Logo verdeckt zu viele Punkte. Auf höchstens 20 % reduzieren.
bad|El lector no recuperó el contenido exacto. Prueba el estilo clásico.|The reader could not recover the exact content. Try the classic style.|Le lecteur n’a pas retrouvé le contenu exact. Essayez le style classique.|Inhalt konnte nicht exakt gelesen werden. Klassischen Stil testen.
read|El contenido leído coincide exactamente con el original. Prueba el resultado en papel antes de imprimir en serie.|The decoded data matches exactly. Test a print before making copies.|Le contenu décodé correspond exactement. Testez une impression avant le tirage.|Der gelesene Inhalt stimmt exakt überein. Vor dem Druck eine Testkopie scannen.
encoded|Contenido codificado|Encoded content|Contenu encodé|Codierter Inhalt
report|Prueba de lectura|Scan test|Test de lecture|Lesetest
format|Formato|Format|Format|Format
width|Ancho|Width|Largeur|Breite
classic|Clásico en blanco y negro|Classic black & white|Classique noir et blanc|Klassisch in Schwarz-Weiß
print|Medidas a 300 ppp|Dimensions at 300 dpi|Dimensions à 300 ppp|Abmessungen bei 300 dpi
exported|Descarga preparada|Download ready|Téléchargement prêt|Download bereit
error|No se pudo completar la operación.|Could not complete this action.|Opération impossible.|Aktion fehlgeschlagen.
edit|Editar diseño|Edit design|Modifier le design|Design ändern
caption|Texto|Text|Texte|Text
area|Ancho del logo|Logo width|Largeur du logo|Logobreite
poster|Cartel|Poster|Affiche|Plakat
`
  .trim()
  .split("\n")
  .map((s) => s.split("|"));
export function translator(lang: string) {
  const col = ["es", "en", "fr", "de"].indexOf(lang) + 1;
  return (key: string) => strings.find((s) => s[0] === key)?.[col] ?? key;
}
