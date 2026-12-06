import type { OravecCallItem, OravecPlanInfo } from "./types";

export const ORAVEC_SAMPLE_PLAN: OravecPlanInfo = {
  packageName: "Mesačný balík hlasového asistenta",
  periodLabel: "December 2026",
  limitMinutes: 120,
};

export const ORAVEC_SAMPLE_CALLS: OravecCallItem[] = [
  // Nedeľa 06. 12. 2026 (4 hovory - víkend)
  {
    id: "cartesia_oravec_20261206_04",
    callerNumber: "+421 905 412 889",
    startedAt: "2026-12-06T16:42:00+01:00",
    durationSec: 64,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "vikend",
    summary:
      "Volajúci sa informoval, kedy bude Autoservis Oravec najbližšie otvorený. Asistent mu oznámil otváracie hodiny v pondelok od 8:00 do 16:30 a upozornil na možnosť online rezervácie na autoservisoravec.sk. Volajúci poďakoval a ukončil hovor.",
  },
  {
    id: "cartesia_oravec_20261206_03",
    callerNumber: "+421 911 284 510",
    startedAt: "2026-12-06T14:18:00+01:00",
    durationSec: 112,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "vikend",
    summary:
      "Zákazník mal záujem o prezutie zimných pneumatík a uskladnenie letnej sady pre vozidlo Škoda Octavia. Asistent informoval, že pneuservis vrátane hustenia dusíkom je v ponuke, a nasmeroval volajúceho na formulár Online rezervácia na webe autoservisoravec.sk.",
  },
  {
    id: "cartesia_oravec_20261206_02",
    callerNumber: "+421 907 639 104",
    startedAt: "2026-12-06T11:35:00+01:00",
    durationSec: 128,
    status: "completed",
    endedReason: "Volajúci ukončil hovor",
    windowType: "vikend",
    summary:
      "Volajúci sa pýtal na výmenu oleja v automatickej prevodovke DSG a orientačnú cenu. Asistent potvrdil, že servis vykonáva plnenie oleja v automatických prevodovkách, a odporučil odoslať online objednávku s VIN číslom vozidla pre nacenenie v pondelok ráno.",
  },
  {
    id: "cartesia_oravec_20261206_01",
    callerNumber: "+421 948 773 219",
    startedAt: "2026-12-06T09:50:00+01:00",
    durationSec: 76,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "vikend",
    summary:
      "Zákazník potreboval skontrolovať 3D geometriu kolies po prejdení výmoľom. Asistent ho informoval o aktuálnych víkendových hodinách a navigoval na online rezerváciu termínu na stránke autoservisoravec.sk.",
  },

  // Sobota 05. 12. 2026 poobede (3 hovory - víkend)
  {
    id: "cartesia_oravec_20261205_03",
    callerNumber: "+421 903 551 842",
    startedAt: "2026-12-05T17:15:00+01:00",
    durationSec: 134,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "vikend",
    summary:
      "Volajúci sa pýtal na kalibráciu ADAS radaru a kamery po výmene čelného skla na VW Tiguan. Asistent potvrdil špecializáciu na ADAS kalibráciu aj autosklá a naviedol zákazníka na rezerváciu termínu cez autoservisoravec.sk.",
  },
  {
    id: "cartesia_oravec_20261205_02",
    callerNumber: "+421 915 802 367",
    startedAt: "2026-12-05T14:40:00+01:00",
    durationSec: 88,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "vikend",
    summary:
      "Zákazník sa informoval o príprave a kontrole vozidla pred STK vrátane nastavenia svetlometov. Asistent uviedol orientačnú cenu prípravy pred STK 20 € a odporučil rezerváciu termínu online.",
  },
  {
    id: "cartesia_oravec_20261205_01",
    callerNumber: "+421 905 918 440",
    startedAt: "2026-12-05T12:55:00+01:00",
    durationSec: 59,
    status: "completed",
    endedReason: "Volajúci ukončil hovor",
    windowType: "vikend",
    summary:
      "Volajúci chcel overiť, či je servis v sobotu poobede ešte otvorený pre servis a plnenie klimatizácie. Asistent mu vysvetlil sobotné hodiny do 12:00 a navigoval ho na online objednávku na webe.",
  },

  // Piatok 04. 12. 2026 po 17:00 (2 hovory)
  {
    id: "cartesia_oravec_20261204_02",
    callerNumber: "+421 911 409 721",
    startedAt: "2026-12-04T19:22:00+01:00",
    durationSec: 95,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Zákazník hlásil pískanie bŕzd na prednej náprave a potreboval kompletný servis bŕzd s výmenou platničiek. Asistent mu odporučil vyplniť online rezerváciu na autoservisoravec.sk so značkou a ŠPZ vozidla.",
  },
  {
    id: "cartesia_oravec_20261204_01",
    callerNumber: "+421 907 114 632",
    startedAt: "2026-12-04T17:14:00+01:00",
    durationSec: 54,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Volajúci sa pýtal na presnú adresu servisu vo Veľkých Kostoľanoch pri vyzdvihnutí vozidla. Asistent nadiktoval adresu Ľudovíta Štúra 700/130 a odporučil spojiť sa telefonicky počas pracovných hodín od 8:00.",
  },

  // Štvrtok 03. 12. 2026 po 17:00 (3 hovory)
  {
    id: "cartesia_oravec_20261203_03",
    callerNumber: "+421 948 310 598",
    startedAt: "2026-12-03T20:05:00+01:00",
    durationSec: 118,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Zákazník mal rozsvietenú kontrolku motora na Audi A4 a potreboval diagnostiku riadiacej jednotky. Asistent informoval o dostupnosti diagnostiky a nasmeroval ho na online rezerváciu termínu.",
  },
  {
    id: "cartesia_oravec_20261203_02",
    callerNumber: "+421 903 742 185",
    startedAt: "2026-12-03T18:31:00+01:00",
    durationSec: 84,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Volajúci zisťoval možnosť dekarbonizácie dieselového motora a úpravy AdBlue systému. Asistent potvrdil oba úkony v ponuke servisu a odporučil zadať požiadavku cez online formulár na webe.",
  },
  {
    id: "cartesia_oravec_20261203_01",
    callerNumber: "+421 915 629 014",
    startedAt: "2026-12-03T17:08:00+01:00",
    durationSec: 72,
    status: "completed",
    endedReason: "Volajúci ukončil hovor",
    windowType: "po_17",
    summary:
      "Zákazník chcel objednať výmenu motorového oleja a všetkých filtrov na počkanie. Asistent uviedol orientačnú cenu práce olejového servisu 40–45 € a navigoval volajúceho na autoservisoravec.sk.",
  },

  // Streda 02. 12. 2026 po 17:00 (2 hovory)
  {
    id: "cartesia_oravec_20261202_02",
    callerNumber: "+421 905 234 971",
    startedAt: "2026-12-02T19:47:00+01:00",
    durationSec: 141,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Volajúci mal záujem o výmenu reťazových rozvodov pri nájazde 185 000 km a chcel vedieť hodinovú sadzbu pre SUV. Asistent spomenul orientačnú normohodinu 35 €/hod pre SUV v pracovný deň a odporučil online rezerváciu s VIN číslom.",
  },
  {
    id: "cartesia_oravec_20261202_01",
    callerNumber: "+421 907 885 420",
    startedAt: "2026-12-02T17:38:00+01:00",
    durationSec: 68,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Zákazník sa pýtal na montáž ťažného zariadenia na Škoda Kodiaq. Asistent potvrdil, že autoservis realizuje montáž ťažných zariadení, a naviedol ho na sekciu Online rezervácia.",
  },

  // Utorok 01. 12. 2026 po 17:00 (2 hovory)
  {
    id: "cartesia_oravec_20261201_02",
    callerNumber: "+421 911 904 156",
    startedAt: "2026-12-01T18:52:00+01:00",
    durationSec: 103,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Volajúci hlásil prasklinu na čelnom skle od kamienka a informoval sa o výmene autoskla. Asistent ho uistil, že servis zabezpečuje opravu aj výmenu autoskiel, a odporučil objednať sa cez web.",
  },
  {
    id: "cartesia_oravec_20261201_01",
    callerNumber: "+421 948 192 673",
    startedAt: "2026-12-01T17:19:00+01:00",
    durationSec: 47,
    status: "completed",
    endedReason: "Volajúci ukončil hovor",
    windowType: "po_17",
    summary:
      "Zákazník volal ohľadom dostupnosti náhradných autodielov na brzdový strmeň. Asistent uviedol, že servis zabezpečuje aj predaj autodielov, a odporučil kontaktovať technika počas pracovných hodín alebo e-mailom.",
  },

  // Pondelok 30. 11. 2026 po 17:00 (2 hovory)
  {
    id: "cartesia_oravec_20261130_02",
    callerNumber: "+421 903 615 290",
    startedAt: "2026-11-30T19:11:00+01:00",
    durationSec: 91,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Volajúci sa informoval o servise podvozku a mechanických opravách zadnej nápravy po zistení vôle na náprave. Asistent ho navigoval na online rezerváciu na stránke autoservisoravec.sk.",
  },
  {
    id: "cartesia_oravec_20261130_01",
    callerNumber: "+421 915 447 803",
    startedAt: "2026-11-30T17:26:00+01:00",
    durationSec: 42,
    status: "completed",
    endedReason: "Asistent ukončil hovor",
    windowType: "po_17",
    summary:
      "Zákazník sa pýtal na otváracie hodiny počas týždňa a v sobotu. Asistent oznámil pracovnú dobu Po–Pi 8:00–16:30 a So 8:00–12:00 a pripomenul možnosť rezervácie online.",
  },
];
