import { esc } from '../dom';
import { TEXT } from '../../content/text';

export function renderAbout(root: HTMLElement) {
  root.innerHTML = `<h1>About</h1>
  <div class="panel"><h2>LIBER SAMEKH — THE BORNLESS ONE</h2><p>A study edition of Aleister Crowley's Liber Samekh (Liber DCCC) with a personal EEG research laboratory. Discovery Science, Inc.</p>
  <p>Text version <span class="mono">${esc(TEXT.text_version)}</span>.</p></div>
  <div class="panel"><h3>What this app is, and is not</h3><p>The ritual's traditional purpose — in Crowley's words, "the Attainment of the Knowledge and Conversation of his Holy Guardian Angel" — is presented as historical and religious material. The EEG laboratory measures physiological activity during reading and contemplation. EEG is not a detector of supernatural entities. No feature of the app indicates, scores or confirms contact with any being, and the app never generates messages attributed to one.</p>
  <p>Contemplative sessions are modern adaptations and do not reproduce the historical operation. Do not use the app with fasting, sleep deprivation, intoxicants or other destabilising practices. Do not make medical, financial or other consequential decisions on the basis of perceived communications.</p></div>
  <div class="panel"><h3>Privacy policy (summary)</h3><p>All sessions, journal entries and recordings are stored in the app's private storage on this phone. The app contains no advertising or analytics code and uploads nothing. When you connect a Neurosity Crown, EEG data travel between the Crown, Neurosity's cloud service and the app under Neurosity's own terms; your Neurosity password goes only to Neurosity. Exports are created on the phone and leave it only when you share them. You can delete any session, or all data, in Settings. Full text: PRIVACY_POLICY.md in the source repository.</p></div>
  <div class="panel"><h3>Known limitations</h3><ul><li>Not yet validated on physical Neurosity hardware.</li><li>Bluetooth streaming is not available in this build (Wi-Fi only).</li><li>Footnote attributions and suspected transcription slips are provisional until collated with the 1929 printing.</li><li>Goodwin (1852) and the Goetia (1904) texts are not yet ingested.</li><li>Consumer EEG cannot separate muscle activity from cortical gamma with certainty.</li></ul></div>`;
}
