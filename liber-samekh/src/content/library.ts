import type { Provenance } from './text';

/**
 * Scholar's Library essays.  Written for this edition (provenance:
 * historical_contextualization unless marked).  Claims are limited to well-documented
 * facts and to what Liber Samekh itself says; each paragraph lists its sources by id
 * (see content/source_manifest.json).  Interpretive positions are attributed, never
 * stated as fact.
 */
export interface Para { text: string; cites: string[]; provenance?: Provenance; }
export interface Essay { id: string; title: string; paras: Para[]; }

export const ESSAYS: Essay[] = [
  { id: 'lineage', title: 'From the Stele of Jeu to Liber Samekh', paras: [
    { text: 'The oldest layer is a Greek rite in a magical papyrus of the Roman period now in the British Library (London Papyrus 46), catalogued in the modern corpus as PGM V.96–172. Its heading names it the stele of Jeu the hieroglyphist. It addresses a "Headless One" (akephalos) as creator of earth and heaven, night and day, and is framed as an exorcism: the operator asks to be freed of a daimon. Its vocabulary mixes Greek, Egyptian and Hebrew-derived divine names with voces magicae, the "barbarous names" whose meaning is unknown.', cites: ['SRC-PGM-V'] },
    { text: 'Charles Wycliffe Goodwin published the papyrus text with an English translation in 1852 (Fragment of a Graeco-Egyptian Work upon Magic, Cambridge Antiquarian Society). His translation rendered the opening address in a form that later occultists adopted.', cites: ['SRC-GOODWIN-1852'] },
    { text: 'In 1904 Crowley issued the Goetia (the first book of the Lesser Key of Solomon, translated by S. L. MacGregor Mathers) with a "Preliminary Invocation" adapted from Goodwin\'s translation. That version, addressing "the Bornless One", is the text usually called the Bornless Invocation or Bornless Ritual; it had circulated in the Golden Dawn milieu before 1904.', cites: ['SRC-GOETIA-1904'] },
    { text: 'Liber Samekh is Crowley\'s later recension. By its own heading it was prepared in An XVII (1921), Sun in Virgo, at the Abbey of Thelema in Cefalù, for Frater Progradior (the Australian Frank Bennett), and it was first printed in 1929 as Appendix IV of Magick in Theory and Practice. Crowley "magically restored" the invocation (Point I), gave English paraphrases of the barbarous names, and added a long commentary (Points II and III). He replaced names in the Goetia version with his own (for example "Ankh-f-n-Khonsu" for Moses and "Khem" for Israel, as Point II, Aa states).', cites: ['SRC-DCCC', 'SRC-MTP-1929'] },
    { text: 'This edition keeps these stages separate. The reader and the Ceremonial Chamber present only Liber Samekh. The Stele, Goodwin and the Goetia version belong to this Library, and no composite text has been made from them.', cites: [], provenance: 'modern_digital_adaptation' },
  ] },
  { id: 'hga', title: 'The Holy Guardian Angel', paras: [
    { text: 'The phrase "Knowledge and Conversation of the Holy Guardian Angel" comes from The Book of the Sacred Magic of Abramelin the Mage, a German grimoire known to English readers through Mathers\'s 1898 translation. Abramelin\'s operation is a prolonged retreat of prayer culminating in this attainment. Liber Samekh\'s own subtitle says it was the ritual Crowley used "during the Semester of His performance of the Operation of the Sacred Magick of ABRAMELIN THE MAGE".', cites: ['SRC-DCCC'] },
    { text: 'Within Liber Samekh, Crowley describes the Angel in several registers at once. Point II calls it "the Unconscious Creature Self - the Spiritual Phallus"; Point III calls it "an intelligible image of his own true Will" and "the Logos or articulate expression of the whole Being of the Adept". He also writes of the Angel as a being who leads, forsakes and returns. Readers have taken both a psychological and a theistic reading from these passages; the text supports quoting both and settling neither.', cites: ['SRC-DCCC'], provenance: 'author_commentary' },
  ] },
  { id: 'thelema', title: 'Thelema and the Aeon of Horus', paras: [
    { text: 'Thelema (Greek, "will") is the religious philosophy Crowley founded on The Book of the Law (Liber AL vel Legis), which he said was dictated to him in Cairo in April 1904. Liber Samekh is written within it: the Point I glosses invoke Nuit, Hadit and Ra-Hoor-Khuit, and Point II, A replaces the Osiris formula of the Golden Dawn\'s Neophyte ritual with "the natural growth of the Child", Horus, on the ground that the new Aeon has begun.', cites: ['SRC-DCCC'] },
  ] },
  { id: 'grade', title: 'The Adeptus Minor grade', paras: [
    { text: 'Liber Samekh is classified "A∴A∴ Publication in Class D for the Grade of Adeptus Minor". In Crowley\'s A∴A∴ the attainment of the Knowledge and Conversation of the Holy Guardian Angel is the work associated with the Adeptus Minor, a grade attributed on the Tree of Life to Tiphereth, the sixth Sephirah. This is why Point II has the Adept stand "on the square of Tiphereth" and says the Angel "appeareth in Tiphereth".', cites: ['SRC-DCCC', 'SRC-777'] },
  ] },
  { id: 'magic-mysticism', title: 'Magic and mysticism', paras: [
    { text: 'Crowley treated ceremonial magic and yogic or mystical practice as complementary methods. Liber Samekh itself joins them: the Adept may be "prepared ... by the practices of Yoga", must make "Samadhi as perfectly as possible upon the truth proclaimed", and is told to analyse the experience afterwards "in rational terms" rather than rest in "fanatical enthusiasm".', cites: ['SRC-DCCC', 'SRC-BOOK4'], provenance: 'author_commentary' },
  ] },
  { id: 'greco-egyptian', title: 'Graeco-Egyptian religion and the magical papyri', paras: [
    { text: 'The Greek Magical Papyri are handbooks of ritual from Roman Egypt (roughly the 2nd century BCE to the 5th century CE). They combine Egyptian temple religion, Greek and Jewish divine names, and astrological and alchemical elements. Many of the names in Liber Samekh (IAO, Abrasax, Osiris as Wennefer, Bes, Apophis) are attested in that milieu; others have no known meaning.', cites: ['SRC-PGM-V'] },
  ] },
  { id: 'symbols', title: 'The evolution of the ceremonial symbolism', paras: [
    { text: 'The papyrus rite has no pentagrams or elemental quarters. The four-quarter structure of Sections B–E — Air in the East, Fire in the South, Water in the West, Earth in the North — and the use of elemental and Spirit pentagrams and grade signs belong to the Golden Dawn system that Crowley inherited, adapted in Point II, which also adds his own Thelemic figures ("the Mark of the Beast"), the widdershins circuit and the Kiblah of Boleskine.', cites: ['SRC-DCCC', 'SRC-LIBER-O'] },
    { text: 'Crowley also gives each quarter a "Solar-Phallic" zootype (a Bird, a Lion, a Dragon-Serpent, a Hippopotamus). These belong to his interpretation, not to the papyrus.', cites: ['SRC-DCCC'], provenance: 'author_commentary' },
  ] },
  { id: 'context', title: "Crowley's historical and philosophical context", paras: [
    { text: 'Aleister Crowley (1875–1947) was an English writer, mountaineer and occultist, a member of the Hermetic Order of the Golden Dawn from 1898, founder of the A∴A∴ (1907) and later head of the Ordo Templi Orientis. Liber Samekh was written at the Abbey of Thelema, the community he led at Cefalù, Sicily, from 1920 until his expulsion from Italy in 1923. His commentary draws freely on contemporary psychoanalysis ("A thorough comprehension of Psycho-analysis will contribute notably to the proper appreciation of this Ritual").', cites: ['SRC-DCCC'] },
  ] },
  { id: 'interpretations', title: 'Psychological and religious interpretations', paras: [
    { text: 'Later readers divide broadly into those who read the Angel as a psychological reality (the unconscious, the higher self, the integrated personality) and those who read it as an objective spiritual being. Both readings can cite Crowley. This app takes neither position. Its EEG laboratory measures physiology during reading and contemplation; it cannot decide between these interpretations and does not try.', cites: [], provenance: 'later_interpretation' },
  ] },
];

/** Side-by-side comparison scaffold. Only Liber Samekh text is ingested; other columns are marked pending, never reconstructed. */
export const COMPARISON = [
  { section: 'A', stele: 'Address to the Headless One as creator of earth and heaven, night and day, light and darkness (PGM V).', goodwin: 'pending ingestion (SRC-GOODWIN-1852)', goetia: 'pending ingestion (SRC-GOETIA-1904)', note: 'Crowley replaces "Osorronophris" by ASAR UN-NEFER and recommends substituting Ra-Hoor-Khuit, then one\'s own Angel (Point II, A line 5).' },
  { section: 'Aa', stele: 'The operator identifies himself as Moses the prophet (PGM V).', goodwin: 'pending', goetia: 'pending', note: 'Crowley: ANKH-F-N-KHONSU and KHEM (Point II, Aa).' },
  { section: 'B–E', stele: 'Strings of names interleaved with the request that all daimons be made subject.', goodwin: 'pending', goetia: 'pending', note: 'Crowley assigns these sections to the four elements and quarters (Point II, B–E).' },
  { section: 'Gg', stele: 'The self-proclamation ("I am the headless daimon, with sight in the feet ...").', goodwin: 'pending', goetia: 'pending', note: '"I am He! the Bornless Spirit! having sight in the feet" (Point I, Gg).' },
];

export const SUPPLEMENTARY = [
  { id: 'SRC-LIBER-O', title: 'Liber O vel Manus et Sagittae', relation: 'Source of the pentagram conventions and signs the commentary presupposes.' },
  { id: 'SRC-LIBER-V', title: 'Liber V vel Reguli', relation: 'A Thelemic pentagram ritual. Not prescribed by Liber Samekh.' },
  { id: 'SRC-LIBER-XXV', title: 'Liber XXV (The Star Ruby)', relation: 'A Thelemic banishing. Liber Samekh says only "the usual formulae of Banishing and Consecration".' },
  { id: 'SRC-LIBER-LXV', title: 'Liber LXV', relation: 'Cited by Liber Samekh (II.A; II.Gg line 9).' },
  { id: 'SRC-777', title: 'Liber 777', relation: 'Correspondence tables cited by Liber Samekh (II.Gg line 1).' },
  { id: 'SRC-BOOK4', title: 'Book 4, Parts II–III', relation: 'Circle design; FIAOF; AUMGN.' },
];
