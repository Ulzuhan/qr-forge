import { useNavigation } from "../suite/ToolHeader";
import type { T } from "./model";
import { useMemo } from "react";
const data = `
shortSearch|Buscar QR|Search QR|Chercher|QR suchen
library|Biblioteca|Library|Bibliothèque|Bibliothek
shortMine|Mis QR|My QRs|Mes QR|Meine QR
mine|Mis códigos QR|My QR codes|Mes codes QR|Meine QR-Codes
all|Todos los códigos|All codes|Tous les codes|Alle Codes
fav|Favoritos|Favorites|Favoris|Favoriten
loose|Sin carpeta|Unfiled|Sans dossier|Ohne Ordner
folder|Carpeta|Folder|Dossier|Ordner
folders|Carpetas|Folders|Dossiers|Ordner
newFolder|Nueva carpeta|New folder|Nouveau dossier|Neuer Ordner
editFolder|Editar carpeta|Edit folder|Modifier le dossier|Ordner bearbeiten
removeFolder|Quitar carpeta|Remove folder|Retirer le dossier|Ordner entfernen
emptyFolder|Los códigos quedarán en «Sin carpeta». Conservarán el diseño y los escaneos.|Codes will move to Unfiled. Their designs and scans will stay intact.|Les codes passeront dans « Sans dossier ». Les designs et les scans seront conservés.|Die Codes bleiben ohne Ordner verfügbar. Designs und Scans bleiben erhalten.
folderName|Nombre de la carpeta|Folder name|Nom du dossier|Ordnername
folderDup|Ya hay una carpeta con ese nombre.|A folder with that name already exists.|Ce nom de dossier existe déjà.|Ein Ordner mit diesem Namen existiert bereits.
color|Color|Color|Couleur|Farbe
campaigns|Campañas|Campaigns|Campagnes|Kampagnen
campaign|Campaña|Campaign|Campagne|Kampagne
newCampaign|Nueva campaña|New campaign|Nouvelle campagne|Neue Kampagne
otherCampaign|Escribe un nombre|Enter a name|Saisissez un nom|Name eingeben
noCampaign|Sin campaña|No campaign|Sans campagne|Keine Kampagne
tagLabel|Etiqueta|Tag|Étiquette|Tag
tags|Etiquetas|Tags|Étiquettes|Tags
eachTag|Separa las etiquetas con comas.|Separate tags with commas.|Séparez les étiquettes par des virgules.|Tags durch Kommas trennen.
tagLimit|Usa hasta 12 etiquetas de 24 caracteres cada una.|Use up to 12 tags of 24 characters each.|Limite de 12 étiquettes de 24 caractères chacune.|Maximal 12 Tags mit je 24 Zeichen.
addFav|Añadir a favoritos|Add to favorites|Ajouter aux favoris|Zu Favoriten hinzufügen
delFav|Quitar de favoritos|Remove from favorites|Retirer des favoris|Aus Favoriten entfernen
new|Nuevo QR|New QR|Nouveau QR|Neuer QR
find|Buscar por nombre, enlace, campaña o #etiqueta|Search by name, link, campaign or #tag|Rechercher un nom, lien, campagne ou #étiquette|Name, Link, Kampagne oder #Tag suchen
search|Buscar códigos|Search codes|Rechercher des codes|Codes suchen
filters|Filtros|Filters|Filtres|Filter
clear|Limpiar filtros|Clear filters|Effacer les filtres|Filter löschen
allStates|Todos|All|Tous|Alle
allTypes|Todos los tipos|All types|Tous les types|Alle Typen
allCampaigns|Todas las campañas|All campaigns|Toutes les campagnes|Alle Kampagnen
allTags|Todas las etiquetas|All tags|Toutes les étiquettes|Alle Tags
type|Tipo|Type|Type|Typ
status|Estado|Status|État|Status
active|Activo|Active|Actif|Aktiv
soon|Por caducar|Expiring soon|Expire bientôt|Läuft bald ab
paused|Pausado|Paused|En pause|Pausiert
expired|Caducado|Expired|Expiré|Abgelaufen
stat-active|Activos|Active|Actifs|Aktiv
stat-soon|Por caducar|Expiring soon|Expiration proche|Laufen bald ab
stat-paused|Pausados|Paused|En pause|Pausiert
stat-expired|Caducados|Expired|Expirés|Abgelaufen
stat-static|Estáticos|Static|Statiques|Statisch
static|Estático|Static|Statique|Statisch
dynamic|Dinámico|Dynamic|Dynamique|Dynamisch
wifi|Wi-Fi|Wi-Fi|Wi-Fi|WLAN
event|Evento|Event|Événement|Termin
contact|Contacto|Contact|Contact|Kontakt
location|Ubicación|Location|Lieu|Standort
qrStudio|Estudio QR|QR studio|Studio QR|QR-Studio
studioCreate|Crear QR estático|Create static QR|Créer un QR statique|Statischen QR erstellen
studioImport|Importar CSV|Import CSV|Importer un CSV|CSV importieren
studioPrint|Etiquetas|Labels|Étiquettes|Etiketten
text|Texto|Text|Texte|Text
url|Enlace fijo|Fixed link|Lien fixe|Fester Link
email|Correo|Email|E-mail|E-Mail
soonHint|En los próximos 7 días|Within the next 7 days|Dans les 7 prochains jours|In den nächsten 7 Tagen
expiresToday|Caduca hoy|Expires today|Expire aujourd’hui|Läuft heute ab
expiresIn|Caduca en {n} días|Expires in {n} days|Expire dans {n} jours|Noch {n} Tage
expiresOne|Caduca mañana|Expires tomorrow|Expire demain|Läuft morgen ab
recent|Más recientes|Newest first|Plus récents|Neueste
oldest|Más antiguos|Oldest first|Plus anciens|Älteste
popular|Más escaneados|Most scans|Plus scannés|Meiste Scans
alphabet|Nombre A–Z|Name A–Z|Nom A–Z|Name A–Z
expiry|Próxima caducidad|Next expiry|Expiration imminente|Nächster Ablauf
sort|Ordenar|Sort|Trier|Sortieren
list|Lista|List|Liste|Liste
grid|Cuadrícula|Grid|Grille|Raster
created|Fecha de creación|Created|Date de création|Erstellt am
until|Hasta|To|Au|Bis
from|Desde|From|Du|Von
invalidDates|La fecha final debe ser igual o posterior al inicio.|The end date must be on or after the start date.|La fin doit être égale ou postérieure au début.|Das Ende darf nicht vor dem Start liegen.
date|Caducidad|Expiry|Expiration|Ablauf
never|Sin caducidad|No expiry|Sans expiration|Kein Ablauf
scans|Escaneos|Scans|Scans|Scans
noStats|Sin seguimiento|Not tracked|Sans suivi|Ohne Tracking
see|Ver resultados|Show results|Voir les résultats|Ergebnisse anzeigen
result|resultados|results|résultats|Ergebnisse
noCodes|No hay códigos aquí|No codes here|Aucun code ici|Keine Codes vorhanden
nothing|No hay coincidencias|No matching codes|Aucun résultat|Keine Treffer
retry|Prueba con otro término o ajusta los filtros.|Try a different search or adjust your filters.|Modifiez votre recherche ou les filtres.|Passe deine Suche oder die Filter an.
emptyHint|Crea un QR o mueve uno desde la biblioteca.|Create a QR or move one from your library.|Créez un QR ou déplacez-en un depuis la bibliothèque.|Erstelle einen QR-Code oder verschiebe einen aus der Bibliothek.
emptyFav|Pulsa la estrella de un QR para tenerlo siempre a mano.|Star a code to keep it close at hand.|Cliquez sur l’étoile d’un QR pour le retrouver ici.|Markiere einen Code mit dem Stern, um ihn hier zu sehen.
close|Cerrar|Close|Fermer|Schließen
cancel|Cancelar|Cancel|Annuler|Abbrechen
back|Volver|Back|Retour|Zurück
save|Guardar|Save|Enregistrer|Speichern
saved|Cambios guardados|Changes saved|Modifications enregistrées|Änderungen gespeichert
options|Más opciones|More options|Plus d’options|Weitere Optionen
loading|Abriendo la biblioteca…|Opening library…|Ouverture de la bibliothèque…|Bibliothek wird geöffnet…
storageError|No se pudo contactar con la biblioteca. Comprueba la conexión e inténtalo de nuevo.|Could not reach your library. Check your connection and try again.|Bibliothèque inaccessible. Vérifiez votre connexion et réessayez.|Bibliothek nicht erreichbar. Prüfe die Verbindung und versuche es erneut.
session|La sesión ha cambiado. Vuelve a iniciar sesión.|Your session changed. Sign in again.|La session a changé. Reconnectez-vous.|Deine Sitzung hat sich geändert. Melde dich erneut an.
folderLimit|Has alcanzado el límite de 250 carpetas.|You have reached the 250-folder limit.|Vous avez atteint la limite de 250 dossiers.|Das Limit von 250 Ordnern ist erreicht.
quota|Has alcanzado el límite de códigos de tu cuenta.|You have reached your account’s QR code limit.|Vous avez atteint la limite de codes de votre compte.|Dein Konto hat das Limit für QR-Codes erreicht.
rate|Demasiados intentos. Espera un momento y vuelve a intentarlo.|Too many attempts. Wait a moment and try again.|Trop de tentatives. Patientez puis réessayez.|Zu viele Versuche. Warte kurz und versuche es erneut.
unknown|Sin confirmar. Revisa el QR.|Unconfirmed. Check the QR code.|Non confirmé. Vérifiez le code QR.|Unbestätigt. QR-Code prüfen.
checking|Comprobando la selección…|Checking your selection…|Vérification de la sélection…|Auswahl wird geprüft…
full|Abrir ficha completa|Open full details|Ouvrir la fiche complète|Alle Details öffnen
stats|Ver estadísticas|View analytics|Voir les statistiques|Statistik anzeigen
advanced|Edición avanzada|Advanced editing|Édition avancée|Erweiterte Bearbeitung
previewError|Vista previa no disponible|Preview unavailable|Aperçu indisponible|Vorschau nicht verfügbar
refreshError|No se pudo actualizar la biblioteca. Se muestran los últimos datos disponibles.|Could not refresh the library. Showing the last available data.|Actualisation impossible. Dernières données disponibles affichées.|Aktualisierung fehlgeschlagen. Die letzten verfügbaren Daten werden angezeigt.
wifiWarning|Este archivo incluye los datos de acceso de la red. Compártelo con cuidado.|This file includes network credentials. Share it with care.|Ce fichier contient les identifiants du réseau. Partagez-le avec précaution.|Diese Datei enthält WLAN-Zugangsdaten. Teile sie mit Bedacht.
printHint|Prueba los códigos con un móvil antes de imprimirlos.|Test the codes on a phone before printing.|Testez les codes avec un téléphone avant l’impression.|Teste die Codes vor dem Druck mit einem Smartphone.
refresh|Actualizar|Refresh|Actualiser|Aktualisieren
code|Código QR|QR code|Code QR|QR-Code
details|Ver detalles|View details|Voir les détails|Details anzeigen
design|Diseño|Design|Design|Design
edit|Editar|Edit|Modifier|Bearbeiten
editDesign|Editar diseño|Edit design|Modifier le design|Design bearbeiten
duplicate|Duplicar diseño|Duplicate design|Dupliquer le design|Design duplizieren
copyStyle|Se conserva el estilo. El nuevo QR tendrá su propio contenido, identificador y contador.|The style is copied. The new QR gets its own content, ID and scan count.|Le style est conservé. Le nouveau QR aura son propre contenu, identifiant et compteur.|Der Stil bleibt erhalten. Der neue QR-Code bekommt eigene Inhalte, eine neue ID und einen eigenen Zähler.
copy|Copia|Copy|Copie|Kopie
newTitle|Nombre del QR|QR name|Nom du QR|Name des QR-Codes
destination|Destino|Destination|Destination|Ziel
printed|Enlace impreso|Printed link|Lien imprimé|Gedruckter Link
payload|Contenido|Content|Contenu|Inhalt
staticHint|El contenido impreso es fijo. Para cambiarlo, duplica el diseño.|Printed content is fixed. Duplicate the design to change it.|Le contenu imprimé est fixe. Dupliquez le design pour le modifier.|Gedruckte Inhalte sind unveränderlich. Dupliziere das Design für neue Inhalte.
changeHint|El QR impreso seguirá siendo el mismo.|The printed QR stays the same.|Le QR imprimé reste identique.|Der gedruckte QR-Code bleibt gleich.
create|Crear código|Create code|Créer le code|Code erstellen
invalidUrl|Introduce una URL http o https sin credenciales.|Enter an HTTP or HTTPS URL without credentials.|Saisissez une URL HTTP ou HTTPS sans identifiants.|HTTP- oder HTTPS-URL ohne Zugangsdaten eingeben.
review|Revisar cambio|Review change|Vérifier le changement|Änderung prüfen
previous|Antes|Before|Avant|Bisher
next|Después|After|Après|Danach
copyLink|Copiar enlace|Copy link|Copier le lien|Link kopieren
copied|Enlace copiado|Link copied|Lien copié|Link kopiert
secret|Nombre de la red|Network name|Nom du réseau|Netzwerkname
star|Marcar favoritos|Add to favorites|Ajouter aux favoris|Als Favoriten markieren
unstar|Quitar favoritos|Remove from favorites|Retirer des favoris|Aus Favoriten entfernen
select|Seleccionar|Select|Sélectionner|Auswählen
pageSelect|Seleccionar página|Select page|Sélectionner la page|Seite auswählen
allSelect|Seleccionar los {n} resultados|Select all {n} results|Sélectionner les {n} résultats|Alle {n} Ergebnisse auswählen
selection|Selección|Selection|Sélection|Auswahl
selected|Seleccionados|Selected|Sélectionnés|Ausgewählt
deselect|Quitar selección|Clear selection|Désélectionner|Auswahl aufheben
perPage|Por página|Per page|Par page|Pro Seite
of|de|of|sur|von
prevPage|Página anterior|Previous page|Page précédente|Vorherige Seite
nextPage|Página siguiente|Next page|Page suivante|Nächste Seite
page|Página|Page|Page|Seite
move|Mover|Move|Déplacer|Verschieben
assign|Asignar campaña|Assign campaign|Affecter une campagne|Kampagne zuweisen
tag|Etiquetar|Add tags|Étiqueter|Tags hinzufügen
pause|Pausar|Pause|Mettre en pause|Pausieren
resume|Reactivar|Reactivate|Réactiver|Aktivieren
download|Descargar|Download|Télécharger|Herunterladen
actions|Acciones|Actions|Actions|Aktionen
apply|Aplicar|Apply|Appliquer|Übernehmen
total|Total|Total|Total|Gesamt
affected|Se aplicará a|Will apply to|À traiter|Anwendbar auf
skipped|Omitidos|Skipped|Ignorés|Übersprungen
toReview|Por revisar|To review|À vérifier|Zu prüfen
unconfirmedHint|Se interrumpió la operación. Comprueba los QR sin confirmar antes de repetir el cambio. No se ha reintentado automáticamente.|The operation was interrupted. Check the unconfirmed codes before trying again. No automatic retry was made.|Opération interrompue. Vérifiez les codes non confirmés avant de réessayer. Aucune nouvelle tentative automatique.|Vorgang unterbrochen. Prüfe unbestätigte QR-Codes vor einem erneuten Versuch. Keine automatische Wiederholung.
ok|Completado|Completed|Terminé|Erledigt
pending|Pendiente|Pending|En attente|Ausstehend
changed|Modificado en otra pestaña|Changed in another tab|Modifié dans un autre onglet|In anderem Tab geändert
already|Sin cambios|Already set|Déjà à jour|Unverändert
fixed|Contenido fijo|Fixed content|Contenu fixe|Fester Inhalt
notFound|No disponible|Unavailable|Indisponible|Nicht verfügbar
renewFirst|Renueva la fecha primero|Renew the expiry first|Renouvelez la date avant|Zuerst Ablauf verlängern
invalid|Revisa los datos|Check the values|Vérifiez les données|Daten prüfen
unreadable|No se pudo leer|Could not read|Lecture impossible|Nicht lesbar
pausedHint|Los enlaces dejarán de redirigir. Los QR impresos y el historial se conservarán.|Links will stop redirecting. Printed codes and history are preserved.|Les liens cesseront de rediriger. Codes imprimés et historique sont conservés.|Die Weiterleitung stoppt. Gedruckte Codes und Verlauf bleiben erhalten.
resumeHint|Solo se reactivarán los códigos pausados con fecha vigente.|Only paused codes that have not expired will reactivate.|Seuls les codes en pause encore valides seront réactivés.|Nur pausierte, noch gültige Codes werden aktiviert.
downloadHint|Un ZIP con un SVG por código. El nombre de cada archivo solo incluye su identificador.|One ZIP with one SVG per code. File names contain only the code ID.|Un ZIP avec un SVG par code. Chaque nom de fichier contient uniquement l’identifiant.|Eine ZIP-Datei mit einem SVG pro Code. Dateinamen enthalten nur die ID.
zip|Descargar ZIP|Download ZIP|Télécharger le ZIP|ZIP herunterladen
bulkHint|Si algún QR cambia antes de confirmar, se omitirá.|Any code changed before confirmation will be skipped.|Les codes modifiés avant la confirmation seront ignorés.|Zwischenzeitlich geänderte Codes werden übersprungen.
resultTitle|Resultado de la operación|Operation results|Résultat de l’opération|Ergebnis der Aktion
showAll|Ver todos|Show all|Tout afficher|Alle anzeigen
more|Ver más|Show more|Voir plus|Mehr anzeigen
less|Ver menos|Show less|Voir moins|Weniger anzeigen
done|Listo|Done|Terminé|Fertig
conflict|Este QR ha cambiado. Tu borrador sigue aquí.|This QR has changed. Your draft is still here.|Ce QR a changé. Votre brouillon est conservé.|Dieser QR-Code wurde geändert. Dein Entwurf bleibt erhalten.
current|Versión actual|Current version|Version actuelle|Aktuelle Version
draft|Tu borrador|Your draft|Votre brouillon|Dein Entwurf
keepDraft|Revisar mi borrador|Review my draft|Revoir mon brouillon|Entwurf prüfen
useCurrent|Usar versión actual|Use current version|Utiliser la version actuelle|Aktuelle Version nutzen
exporting|Preparando descarga…|Preparing download…|Préparation du fichier…|Download wird vorbereitet…
confirm|Confirmar cambio|Confirm change|Confirmer la modification|Änderung bestätigen
removeDate|Quitar caducidad|Remove expiry|Supprimer l’expiration|Ablaufdatum entfernen
newDate|Elige una fecha a partir de hoy.|Choose today or a later date.|Choisissez aujourd’hui ou une date ultérieure.|Wähle heute oder ein späteres Datum.
newCopy|Copia de {name}|Copy of {name}|Copie de {name}|Kopie von {name}
draftHint|Revisa los campos que han cambiado. Al conservar tu borrador se combinarán tus ediciones con los demás cambios.|Review the changed fields. Keeping your draft merges your edits with the other changes.|Vérifiez les champs modifiés. Vous pouvez conserver votre brouillon et intégrer les autres changements.|Prüfe die geänderten Felder. Dein Entwurf übernimmt die übrigen Änderungen.
backLibrary|Volver a la biblioteca|Back to library|Retour à la bibliothèque|Zurück zur Bibliothek
copyFail|Selecciona el enlace para copiarlo.|Select the link to copy it.|Sélectionnez le lien pour le copier.|Wähle den Link zum Kopieren aus.
chooseCampaign|Elige una campaña|Select a campaign|Choisir une campagne|Kampagne auswählen
`;
export const dict = new Map(
  data
    .trim()
    .split("\n")
    .map((line) => {
      const [k, ...texts] = line.split("|");
      return [k, texts];
    }),
);
export function translator(lang: string): T {
  const n = ["es", "en", "fr", "de"].indexOf(lang);
  return (key) => dict.get(key)?.[n] || key;
}
export function useUI() {
  const { lang } = useNavigation();
  return useMemo(() => {
    const t = translator(lang);
    const locale = { es: "es-ES", en: "en-US", fr: "fr-FR", de: "de-DE" }[lang];
    const nf = new Intl.NumberFormat(locale, { useGrouping: "always" });
    const df = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return {
      lang,
      t,
      num: (n: number) => nf.format(n),
      date: (ms: number) => (ms ? df.format(ms) : t("never")),
    };
  }, [lang]);
}
