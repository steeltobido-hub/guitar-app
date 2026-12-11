#!/usr/bin/env python3
"""„Hanumans Reise“: Geschichte, Stationen und Übungen des Abenteuers.

Erzeugt js/epos-data.js (window.EPOS). gen_voice.py liest dieselben Texte für die Sprachaufnahmen.
Nacherzählt nach dem Ramayana des Valmiki; spätere Volksüberlieferung ist im Text als solche erkennbar
(„so erzählt man“). Notation wie im Trainer: Ton = Saite + Bund (E A D G H e), Akkord = [Name].

  python3 tools/epos.py
"""
import json, hashlib, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Sprecher → Stimme (Google Chirp 3 HD, de-DE) und Bild
SPRECHER = {
    '':          {'voice': 'de-DE-Chirp3-HD-Charon', 'name': ''},
    'Hanuman':   {'voice': 'de-DE-Chirp3-HD-Fenrir', 'name': 'Hanuman'},
    'Rama':      {'voice': 'de-DE-Chirp3-HD-Iapetus', 'name': 'Rama'},
    'Sita':      {'voice': 'de-DE-Chirp3-HD-Aoede', 'name': 'Sita'},
    'Jambavan':  {'voice': 'de-DE-Chirp3-HD-Zubenelgenubi', 'name': 'Jambavan'},
    'Sugriva':   {'voice': 'de-DE-Chirp3-HD-Orus', 'name': 'Sugriva'},
    'Angada':    {'voice': 'de-DE-Chirp3-HD-Puck', 'name': 'Angada'},
    'Nala':      {'voice': 'de-DE-Chirp3-HD-Umbriel', 'name': 'Nala'},
    'Sushena':   {'voice': 'de-DE-Chirp3-HD-Sadaltager', 'name': 'Sushena'},
    'Vibhishana': {'voice': 'de-DE-Chirp3-HD-Schedar', 'name': 'Vibhishana'},
    'Surasa':    {'voice': 'de-DE-Chirp3-HD-Kore', 'name': 'Surasa'},
    'Lankini':   {'voice': 'de-DE-Chirp3-HD-Leda', 'name': 'Lankini'},
    'Akshaya':   {'voice': 'de-DE-Chirp3-HD-Enceladus', 'name': 'Akshayakumara'},
    'Kumbhakarna': {'voice': 'de-DE-Chirp3-HD-Algenib', 'name': 'Kumbhakarna'},
    'Kalanemi':  {'voice': 'de-DE-Chirp3-HD-Rasalgethi', 'name': 'Kalanemi'},
    'Ravana':    {'voice': 'de-DE-Chirp3-HD-Alnilam', 'name': 'Ravana'},
}

E = lambda *l: [['', t] for t in l]          # Erzähler-Zeilen
def S(who, *l): return [[who, t] for t in l]

def rep(seq, n): return (' '.join([seq] * n)).split()

KAPITEL = [
  # ------------------------------------------------------------------ 1
  dict(id='k1', titel='Kishkindha', sub='Stufe 1–2 · Leersaiten und erste Töne', stufe=1, bg='kishkindha', boden='erde', enc=[
    dict(typ='talk', lines=E(
      'Vor langer Zeit entführte Ravana, der zehnköpfige König von Lanka, die Prinzessin Sita.',
      'Ihr Gemahl Rama und sein Bruder Lakshmana fanden Freunde bei den Vanaras im Königreich Kishkindha.',
      'Du bist Hanuman, Sohn des Windgottes Vayu. Als Kind hast du die Weisen geärgert, und ihr Fluch ließ dich deine Kräfte vergessen.',
      'Deine Gitarre wird sie wecken. Zum Weiterlesen tippst du oder schlägst eine Saite an.')),
    dict(typ='talk', npc='rama', lines=S('Rama',
      'Hanuman, du ziehst mit Angada und Jambavan nach Süden. Nimm meinen Ring.',
      'Wenn du Sita findest, wird sie daran erkennen, dass ich dich schicke.') + E('Hanuman verneigt sich und nimmt den Ring.')),
    dict(typ='lichter', skin='diya', tg='E0 A0 D0 G0 H0 e0', lines=E(
      'Die Suchenden verirren sich in einer dunklen Höhle. Zünde die sechs Lampen an, von der tiefen E-Saite bis zur hohen e-Saite.',
      'Du musst nichts greifen. Schlag jede Saite einzeln an und lass sie klingen.'),
      after=E('Im Licht der Lampen finden die Vanaras den Ausgang.')),
    dict(typ='feind', foes=[dict(spr='angada', tg='e0 e1 e3'), dict(spr='angada', tg='H0 H1 H3')], freund=True, lines=S('Angada',
      'Bevor wir weiterziehen, zeig mir, was du kannst! Mein Übungsschild gibt nur beim richtigen Ton nach.') + E(
      'Spiel den Ton auf dem Schild, bevor Angada bei dir ist. Erst auf der hohen e-Saite, dann auf der H-Saite.'),
      after=S('Angada', 'Nicht schlecht, Sohn des Windes!')),
    dict(typ='steine', skin='fluss', tg='G0 G2 G3 G2 G0', lines=E(
      'Ein reißender Fluss. Jeder richtige Ton legt einen Stein: G-Saite, leer, 2. und 3. Bund.')),
    dict(typ='steine', skin='fluss', tg='D0 D2 D3 A0 A2 A3', lines=E('Noch ein Fluss, diesmal auf D- und A-Saite.')),
    dict(typ='lehrer', npc='jambavan', wachsen=True, steps=[
      dict(lines=E('Die Vanaras erreichen das Meer. Niemand traut sich den Sprung nach Lanka zu.') + S('Jambavan',
        'Hanuman, warum schweigst du? Du bist der Sohn des Windes. Erinnere dich an deine Kraft!',
        'Spiel die Spinnen-Übung: Zeigefinger, Mittelfinger, Ringfinger, kleiner Finger, Bund 1 bis 4. Mit jedem Ton wächst du.'),
        tg='E1 E2 E3 E4 A1 A2 A3 A4 D1 D2 D3 D4 G1 G2 G3 G4')],
      after=E('Hanuman wächst, bis er so groß ist wie ein Berg.', 'Mit einem gewaltigen Sprung hebt er ab über das Meer.')),
  ]),
  # ------------------------------------------------------------------ 2
  dict(id='k2', titel='Der Sprung über das Meer', sub='Stufe 3 · Melodien', stufe=3, bg='meer', boden='meer', flug=True, enc=[
    dict(typ='talk', lines=E('Hanuman fliegt über das Meer. Unter ihm glitzern die Wellen.')),
    dict(typ='tor', skin='berg', tg='D0 D2 G0 G2 G0 D2 D0 A3', lines=E(
      'Aus dem Wasser steigt der goldene Berg Mainaka. Er bietet Hanuman eine Rast an.',
      'Hanuman will keine Zeit verlieren. Er dankt dem Berg mit einer Melodie.'),
      after=E('Hanuman berührt den Gipfel zum Gruß und fliegt weiter.')),
    dict(typ='tor', skin='schrumpfen', npc='surasa', tg='G2 G0 D3 D2 D0 A3 A2 A0', lines=S('Surasa',
      'Ich bin Surasa, Mutter der Schlangen. Die Götter haben mir erlaubt, jeden zu verschlingen, der hier vorbeikommt.') + E(
      'Je größer Hanuman wird, desto weiter öffnet Surasa ihr Maul. Da hat er eine Idee: Er wird winzig klein.',
      'Spiel die Melodie abwärts, Ton für Ton. Mit jedem Ton schrumpft Hanuman.'),
      after=E('Blitzschnell fliegt der winzige Hanuman in Surasas Maul hinein und wieder hinaus.') + S('Surasa',
      'Klug bist du, Sohn des Windes. Geh, und mögest du Sita finden.')),
    dict(typ='feind', foes=[dict(spr='simhika', tg='A3 D0 D2 D3 G0 G0', gross=True)], lines=E(
      'Plötzlich wird Hanuman nach unten gezogen. Die Dämonin Simhika hat seinen Schatten auf dem Wasser gepackt!',
      'Spiel die Töne auf ihrem Schild, bevor sie dich erreicht.'),
      after=E('Hanuman befreit sich, und Simhika versinkt in den Wellen.')),
    dict(typ='talk', lines=E('Hanuman landet auf dem Berg Trikuta. Vor ihm leuchtet die goldene Stadt Lanka.')),
  ]),
  # ------------------------------------------------------------------ 3
  dict(id='k3', titel='Lanka bei Nacht', sub='Stufe 4 · Erste Akkorde', stufe=4, bg='lanka', boden='stein', enc=[
    dict(typ='talk', lines=E('Hanuman macht sich klein wie eine Katze und schleicht im Mondlicht zum Stadttor.')),
    dict(typ='lehrer', npc='jambavan', vision=True, steps=[
      dict(lines=E('Da erinnert er sich an Jambavans Worte:') + S('Jambavan',
        'Gegen Rakshasas helfen keine einzelnen Töne. Du brauchst Akkorde.',
        'Der erste heißt Em. Mittelfinger auf die A-Saite, Ringfinger auf die D-Saite, beide im 2. Bund. Dann über alle Saiten schlagen. Dreimal.'),
        tg='[Em] [Em] [Em]'),
      dict(lines=S('Jambavan', 'Jetzt Am. Mittel- und Ringfinger rutschen eine Saite weiter Richtung Boden, auf D- und G-Saite. Der Zeigefinger kommt auf die H-Saite, 1. Bund.',
        'Die tiefe E-Saite bleibt still. Dreimal.'), tg='[Am] [Am] [Am]')]),
    dict(typ='boss', spr='lankini', lines=S('Lankini', 'Halt! Ich bin Lankini, die Wächterin dieser Stadt. Niemand betritt Lanka ohne meinen Willen!') + E(
      'Sie schlägt im Takt mit ihrem Dreizack auf den Boden. Spiel den Akkord, bevor die vier Schläge vorbei sind.'),
      phases=[dict(bpm=56, beats=4, seq='[Em] [Am] [Em] [Am] [Em] [Am]', need=5)],
      after=S('Lankini', 'Brahma hat mir einst gesagt: Wenn mich ein Vanara besiegt, ist das Ende der Rakshasas nah.', 'Geh hinein, Hanuman.')),
    dict(typ='feind', foes=[dict(spr='rakshasa', tg='[Em] [Am]'), dict(spr='rakshasa2', tg='[Am] [Em]')], lines=E(
      'Zwei Wächter versperren den Weg zum Palast. Ihre Schilde brechen nur bei Akkorden.'),
      after=E('Hanuman huscht an den Wachen vorbei, hinein in den Hain der Ashoka-Bäume.')),
  ]),
  # ------------------------------------------------------------------ 4
  dict(id='k4', titel='Im Ashoka-Hain', sub='Stufe 4–5 · Akkorde E, A, D', stufe=4, bg='ashoka', boden='gras', enc=[
    dict(typ='lehrer', npc='sita', steps=[
      dict(lines=E('Unter einem Ashoka-Baum sitzt Sita, traurig, aber ungebrochen.',
        'Damit sie nicht erschrickt, erzählt Hanuman aus seinem Versteck leise Ramas Geschichte. Begleite ihn.',
        'Akkord E: wie Em, nur kommt der Zeigefinger dazu, auf die G-Saite im 1. Bund. Dreimal.'), tg='[E] [E] [E]'),
      dict(lines=E('Akkord A: Zeige-, Mittel- und Ringfinger nebeneinander im 2. Bund, auf D-, G- und H-Saite. Ab der A-Saite anschlagen.'), tg='[A] [A] [A]'),
      dict(lines=E('Akkord D: Zeigefinger G-Saite 2. Bund, Ringfinger H-Saite 3. Bund, Mittelfinger hohe e-Saite 2. Bund. Erst ab der D-Saite anschlagen.'), tg='[D] [D] [D]')],
      after=S('Sita', 'Wer erzählt hier von Rama?') + S('Hanuman', 'Ich bin Hanuman, Ramas Bote. Sieh, hier ist sein Ring.') +
        S('Sita', 'Das ist wirklich sein Ring! Nimm mein Haarjuwel und bring es ihm. Sag ihm, dass ich auf ihn warte.')),
    dict(typ='feind', foes=[dict(spr='rakshasa', tg='[A] [D]'), dict(spr='rakshasa2', tg='[E] [A]'), dict(spr='rakshasa', tg='[D] [Em]')], lines=E(
      'Die Wächterinnen des Hains schlagen Alarm. Ravanas Krieger stürmen heran!'),
      after=E('Hanuman reißt die Bäume des Hains aus, damit Ravana weiß: Rama hat Freunde.')),
    dict(typ='boss', spr='akshaya', lines=S('Akshaya', 'Ich bin Akshayakumara, Sohn des Ravana. Du wirst für diesen Frevel büßen!') + E(
      'Ein schneller Kampf: Wechsle zwischen den Akkorden, bevor seine Schläge treffen.'),
      phases=[dict(bpm=56, beats=4, seq='[A] [D] [A] [D] [E] [A] [E] [A]', need=6),
              dict(bpm=66, beats=4, seq='[Em] [A] [D] [Am] [E] [D]', need=5)],
      between=[S('Akshaya', 'Du bist stärker, als du aussiehst, Affe!')],
      after=E('Akshayakumara fällt. In Lanka bebt die Erde vor Ravanas Zorn.')),
  ]),
  # ------------------------------------------------------------------ 5
  dict(id='k5', titel='Lanka brennt', sub='Stufe 5 · Akkordwechsel mit G und C', stufe=5, bg='brand', boden='stein', enc=[
    dict(typ='talk', lines=E(
      'Ravanas Sohn Indrajit fesselt Hanuman mit einer Waffe Brahmas. Aus Ehrfurcht vor Brahma wehrt Hanuman sich nicht.',
      'Vor Ravanas Thron fordert Hanuman, Sita freizulassen. Ravana will ihn töten lassen.',
      'Doch Ravanas Bruder Vibhishana mahnt: Einen Boten tötet man nicht. Da befiehlt Ravana, Hanumans Schweif anzuzünden.')),
    dict(typ='lehrer', steps=[
      dict(lines=E('Der Schweif brennt, aber das Feuer tut Hanuman nicht weh. Zwei neue Akkorde geben ihm Kraft.',
        'Akkord G: Mittelfinger tiefe E-Saite 3. Bund, Zeigefinger A-Saite 2. Bund, Ringfinger hohe e-Saite 3. Bund. Dreimal.'), tg='[G] [G] [G]'),
      dict(lines=E('Akkord C: Ringfinger A-Saite 3. Bund, Mittelfinger D-Saite 2. Bund, Zeigefinger H-Saite 1. Bund. Tiefe E-Saite auslassen. Dreimal.'), tg='[C] [C] [C]')]),
    dict(typ='lichter', skin='dach', tg='[G] [C] [G] [C] [D] [G] [Em] [C]', lines=E(
      'Hanuman springt von Dach zu Dach. Jeder Akkord setzt ein Dach in Flammen. Sitas Hain bleibt verschont.')),
    dict(typ='feind', foes=[dict(spr='rakshasa', tg='[G] [C]'), dict(spr='rakshasa2', tg='[C] [G] [D]')], lines=E('Ravanas Krieger wollen das Feuer aufhalten.')),
    dict(typ='talk', lines=E('Hanuman löscht seinen Schweif im Meer und springt zurück zu Rama.') + S('Rama',
      'Hanuman, du hast Sita gefunden. Das vergesse ich dir nie.')),
  ]),
  # ------------------------------------------------------------------ 6
  dict(id='k6', titel='Die Brücke Ram Setu', sub='Stufe 6 · Rhythmus', stufe=6, bg='setu', boden='sand', enc=[
    dict(typ='talk', lines=E('Vibhishana verlässt seinen Bruder Ravana und schließt sich Rama an.',
      'Um nach Lanka zu kommen, braucht Ramas Heer eine Brücke über das Meer.')),
    dict(typ='talk', npc='vanara', lines=S('Nala', 'Ich bin Nala, Sohn des Baumeisters Vishvakarma. Wir bauen die Brücke, und zwar im Takt!',
      'Jeder Akkord im richtigen Takt ist ein Stein. So erzählt man: Steine, auf die Ramas Name geschrieben war, gingen nicht unter.')),
    dict(typ='setu', lines=E('Spiel jeden Akkord, bevor die vier Schläge vorbei sind. Verpasste Steine kosten keine Herzen, aber die Brücke wird nur fertig, wenn genug sitzen.'),
      phases=[dict(bpm=66, beats=4, seq='[G] [D] [Em] [C] [G] [D] [Em] [C]', need=6),
              dict(bpm=72, beats=4, seq='[C] [G] [Am] [Em] [C] [G] [Am] [Em]', need=6),
              dict(bpm=80, beats=4, seq='[G] [C] [D] [G] [Am] [G] [C] [E]', need=6)],
      between=[E('Ein kleines Eichhörnchen rollt sich im Sand und schüttelt ihn zwischen die Steine. Rama streicht ihm dankbar über den Rücken.',
                 'Seitdem, so erzählt man, tragen diese Eichhörnchen drei helle Streifen.'),
               E('Fünf Tage bauen die Vanaras. Die Brücke ist fast fertig!')],
      after=E('Die Brücke steht. Ramas Heer marschiert nach Lanka.')),
  ]),
  # ------------------------------------------------------------------ 7
  dict(id='k7', titel='Kumbhakarna erwacht', sub='Stufe 7 · Riffs und Tonleitern', stufe=7, bg='halle', boden='stein', enc=[
    dict(typ='talk', lines=E('Die Schlacht beginnt. Ravana schickt nach seinem Bruder Kumbhakarna, der monatelang schläft.',
      'Mit Trommeln, Muscheln und Elefanten wecken ihn die Rakshasas.')),
    dict(typ='tor', skin='ruf', tg='E0 E3 A0 A2 D0 D2 G0 G2 H0 H3 e0 e3', lines=E(
      'Hanuman ruft die Vanaras zusammen. Spiel die Pentatonik-Treppe: auf jeder Saite zwei Töne, von tief nach hoch.')),
    dict(typ='feind', foes=[dict(spr='rakshasa', tg='E0 E3 A0 A2'), dict(spr='rakshasa2', tg='A0 D2 A0 D4')], lines=E('Kumbhakarnas Vorhut greift an. Ihre Schilde brechen bei kurzen Riffs.')),
    dict(typ='boss', spr='kumbhakarna', lines=S('Kumbhakarna', 'Wer wagt es, mich zu wecken? Ich bin hungrig, und ich bin wütend!') + E(
      'Kumbhakarna ist zu gewaltig für einen allein. Halte ihn auf, bis Rama bereit ist.'),
      phases=[dict(bpm=70, beats=4, seq='[Am] [G] [C] [E] [Am] [G] [C] [E]', need=6),
              dict(notes=True, seq='E0 E0 E3 E0 E0 A0 E0 E0 E3 E0 A0 A2')],
      between=[E('Der Riese wankt! Spiel jetzt den Galopp-Riff in E, ohne Zeitdruck.')],
      after=E('Hanuman hält den Riesen auf, bis Ramas Pfeile ihn treffen. Kumbhakarna fällt.')),
  ]),
  # ------------------------------------------------------------------ 8
  dict(id='k8', titel='Der Berg der Heilkräuter', sub='Stufe 8 · Neue Akkorde', stufe=8, bg='himalaya', boden='schnee', enc=[
    dict(typ='talk', npc='sushena', lines=E('Im Kampf wird Lakshmana schwer verwundet.') + S('Sushena',
      'Nur die Kräuter vom Berg im Himalaya können ihn retten. Aber du musst vor Sonnenaufgang zurück sein!')),
    dict(typ='lehrer', npc='sushena', steps=[
      dict(lines=S('Sushena', 'Merk dir die Heilakkorde. Am7: wie Am, nur ohne den Ringfinger. Die G-Saite klingt leer.'), tg='[Am7] [Am7] [Am7]'),
      dict(lines=S('Sushena', 'Em7: wie Em, aber der Ringfinger bleibt weg. Nur der Mittelfinger auf der A-Saite, 2. Bund.'), tg='[Em7] [Em7] [Em7]'),
      dict(lines=S('Sushena', 'Cmaj7: wie C, aber der Zeigefinger hebt ab, die H-Saite klingt leer.'), tg='[Cmaj7] [Cmaj7] [Cmaj7]')]),
    dict(typ='feind', foes=[dict(spr='kalanemi', tg='[Am7] [Em7] [Cmaj7]')], lines=E(
      'Unterwegs bietet ein frommer Mann Rast und Wasser an. So erzählt man: Es ist der Rakshasa Kalanemi, von Ravana geschickt.') + S('Kalanemi',
      'Bleib doch, Bruder. Trink aus meinem Teich, du hast noch viel Zeit.'),
      after=E('Hanuman durchschaut die List und eilt weiter.')),
    dict(typ='lichter', skin='kraut', tg='[Asus2] [Dsus2] [Asus4] [Dsus4] [Am7] [Em7]', lines=E(
      'Der Berg leuchtet von Kräutern. Jeder Akkord lässt eines aufleuchten.',
      'Asus2 ist A ohne den Finger auf der H-Saite, Dsus2 ist D ohne den Finger auf der hohen e-Saite. Bei Asus4 rutscht der Ringfinger auf der H-Saite in den 3. Bund, bei Dsus4 kommt der kleine Finger auf die hohe e-Saite, 3. Bund.')),
    dict(typ='setu', skin='berg', lines=E('Welches Kraut ist das richtige? Hanuman weiß es nicht und hebt den ganzen Berg an!',
      'Spiel im Takt, bevor die Sonne aufgeht.'),
      phases=[dict(bpm=66, beats=4, seq='[Am7] [Cmaj7] [Em7] [Asus2] [Am7] [Cmaj7] [Dsus2] [Em7]', need=6)],
      after=E('Hanuman fliegt mit dem Berg zurück. Sushena findet das Kraut, und Lakshmana steht wieder auf.')),
  ]),
  # ------------------------------------------------------------------ 9
  dict(id='k9', titel='Ravana', sub='Stufe 9 · Lieder begleiten', stufe=9, bg='schlacht', boden='erde', traegt=True, enc=[
    dict(typ='talk', lines=E('Lakshmana besiegt Indrajit. Nun zieht Ravana selbst in die Schlacht.',
      'Rama kämpft zu Fuß gegen Ravanas Streitwagen. Da nimmt Hanuman ihn auf seine Schultern.') + S('Hanuman', 'Steig auf, Herr. Ich trage dich.')),
    dict(typ='boss', spr='ravana', lines=S('Ravana', 'Ein Affe trägt einen Menschen gegen den König von Lanka? Lächerlich!') + E(
      'Jeder Kopf Ravanas fällt bei einem Akkord. Spiel im Takt, wie in einem Lied.'),
      phases=[dict(bpm=66, beats=4, seq='[G] [C] [D] [G] [Em] [C] [D] [G] [Am] [D]', need=8),
              dict(bpm=72, beats=4, seq='[G] [G7] [C] [Am] [D] [D7] [G] [Em] [C] [D]', need=8),
              dict(bpm=60, beats=4, seq='[G] [D] [Em] [C] [G] [D] [G]', need=7)],
      between=[S('Ravana', 'Meine Köpfe wachsen immer wieder nach! Du kannst mich nicht besiegen!'),
               E('Matali, der Wagenlenker der Götter, erinnert Rama an die Waffe Brahmas.', 'Spiel ein letztes Mal, und Rama lässt den Pfeil fliegen.')],
      after=E('Der Pfeil Brahmas trifft Ravana ins Herz. Der König von Lanka fällt.', 'Sita ist frei.')),
  ]),
  # ------------------------------------------------------------------ 10
  dict(id='k10', titel='Heimkehr nach Ayodhya', sub='Stufe 10 · Fingerpicking', stufe=10, bg='ayodhya', boden='stein', enc=[
    dict(typ='talk', lines=E('Vierzehn Jahre sind vorbei. Rama, Sita und Lakshmana kehren nach Ayodhya zurück.',
      'Die Menschen stellen Lampen auf, um ihnen den Weg zu leuchten. Daran erinnert, so erzählt man, bis heute das Lichterfest Diwali.')),
    dict(typ='lichter', skin='diya', tg='A0 D2 G2 H1 e0 H1 G2 D2', lines=E(
      'Zupf das Am-Arpeggio: Greif Am und spiel die Saiten einzeln, von der A-Saite hinauf und wieder hinab.')),
    dict(typ='lichter', skin='diya', tg='A3 G0 H1 e0 A3 G0 H1 e0', lines=E(
      'Jetzt Bass und Akkord in C: Daumen auf der A-Saite, dann G, H und hohe e-Saite.')),
    dict(typ='lichter', skin='diya', tg='E3 H0 D0 H0 E3 e3 D0 H0', lines=E(
      'Zum Schluss das Travis-Muster in G: Der Daumen wechselt zwischen tiefer E- und D-Saite, dazwischen klingen H- und hohe e-Saite.')),
    dict(typ='talk', npc='rama', lines=S('Rama', 'Hanuman, ohne dich hätte ich Sita nie gefunden. Was wünschst du dir?') +
      S('Hanuman', 'Nur, dass ich dir immer dienen darf, solange man deine Geschichte erzählt.') +
      E('So endet Hanumans Reise. Und du hast auf dem Weg Gitarre spielen gelernt.')),
  ]),
]


def tok(s):
    return s.split() if isinstance(s, str) else s


def vid(who, text):
    v = SPRECHER[who]['voice']
    return hashlib.sha1(f'{v}|{text}'.encode()).hexdigest()[:12]


def all_lines():
    out = []
    def add(lines):
        for who, t in lines or []:
            out.append((who, t))
    for k in KAPITEL:
        for e in k['enc']:
            add(e.get('lines')); add(e.get('after'))
            for st in e.get('steps', []): add(st['lines'])
            for b in e.get('between', []): add(b)
    return out


CHECK = re.compile(r'^(\[[A-Za-z0-9#]+\]|[EADGHe][0-9]{1,2})$')


def build():
    import subprocess
    chords = set(json.loads(subprocess.check_output(['node', '-e',
        "global.window={};require('./js/gt-data.js');console.log(JSON.stringify(Object.keys(window.GT_DATA.chords)))"], cwd=ROOT)))
    def conv(lines):
        return [[w, t, vid(w, t)] for w, t in lines or []]
    def targets(s):
        out = []
        for t in tok(s):
            assert CHECK.match(t), t
            if t[0] == '[':
                assert t[1:-1] in chords, f'unbekannter Akkord {t}'
            out.append(t)
        return out
    data = []
    for k in KAPITEL:
        kk = {x: k[x] for x in k if x != 'enc'}
        kk['enc'] = []
        for e in k['enc']:
            ee = dict(e)
            for f in ('lines', 'after'):
                if f in ee: ee[f] = conv(ee[f])
            if 'between' in ee: ee['between'] = [conv(b) for b in ee['between']]
            if 'tg' in ee: ee['tg'] = targets(ee['tg'])
            if 'steps' in ee: ee['steps'] = [dict(lines=conv(s['lines']), tg=targets(s['tg'])) for s in ee['steps']]
            if 'foes' in ee: ee['foes'] = [dict(f, tg=targets(f['tg'])) for f in ee['foes']]
            if 'phases' in ee: ee['phases'] = [dict(p, seq=targets(p['seq'])) for p in ee['phases']]
            kk['enc'].append(ee)
        data.append(kk)
    names = {w: v['name'] for w, v in SPRECHER.items()}
    js = '/* erzeugt von tools/epos.py, nicht von Hand ändern */\nwindow.EPOS = ' + json.dumps({'kapitel': data, 'namen': names}, ensure_ascii=False, separators=(',', ':')) + ';\n'
    (ROOT / 'js/epos-data.js').write_text(js)
    n = sum(len(k['enc']) for k in data)
    print(f'{len(data)} Kapitel, {n} Stationen, {len(all_lines())} Sprechzeilen, {sum(len(t) for _, t in all_lines())} Zeichen')


if __name__ == '__main__':
    build()
