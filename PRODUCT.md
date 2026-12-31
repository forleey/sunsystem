# STARBLAZER

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

Ein Weltraumspiel mit steuerbarem Schiff, Navigation, Kampf und begehbarem Schiffsinneren. Der Nutzer entwickelt die Web-App weiter, nicht den separaten Unity-Port.

## Operating Context

Three.js mit nativen ES-Modulen und lokalen Assets. Die Live-Vorschau im Heddle-Browser nutzt dieselben Modelle und Shader wie der Flug. Ziel sind 60 fps auf dem M4 Pro bei voller Detailqualität und dokumentierter interner Renderauflösung. Die Flugsteuerung ist für Tastatur und Maus ausgelegt.

## Capabilities and Constraints

- Kleines, wendiges Kampfschiff, kein Frachter oder grosser Schlachtkreuzer. Der freigegebene Entwurf beginnt bei rund 32 m Laenge.
- Vorhandene Navigation, Laser, Torpedos, Zielerfassung, Radar und Boarding bleiben erhalten.
- Innenraum und Aussenhuelle haben denselben metrischen Schiffsvertrag. Innenraum in Metern, Weltraumszene in Kilometern; beide werden mit gekoppelten Kameras im gemeinsamen Composer gerendert.
- Fenster zeigen das echte Spiel-Weltall. Keine nachgebildete Erde, keine Weltraumtextur als Fensteraussicht.
- Hohe technische Detaildichte durch modellierte Struktur und gebackene Materialdetails, mit gemessenen Leistungsgrenzen.
- Startbildschirm, Musikoption und bestehende Titel-Performancekorrekturen bleiben erhalten.
- Keine Veroeffentlichung oder Commits ohne Auftrag.

## Brand Commitments

Die gesamte Spielwelt ist dunkel, mystisch und fremdartig. Harte Lichtkanten, tiefe Schatten und selektiver Bloom lassen die Silhouetten lesbar. Vesper und Teile der Flotte tragen schwarze, nasse und verschmutzte Metallhäute, freiliegende Leitungen und grün glühende Antriebe. Im etwas helleren Innenraum setzen sich das ölige Metall, die offenen Leitungen und die tiefen Fensterrahmen fort. Automatische Schiebetüren verbinden die Räume mit dem Mittelgang. Glänzende Orbitalstädte mit hellen Türmen, Erzminen mit glühenden Schmelzöfen und das fremde Portal bei Pluto haben jeweils eigene Formen und Lichtfarben.
