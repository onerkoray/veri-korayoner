// Yazar kimliği: korayoner.dev'deki Person kümesine bağlanır (aynı @id).
// Kimlik bağlantıları ana profil ile aynıdır.
// Değiştirme: önce korayoner.dev/hakkimda JSON-LD'si, sonra burası.
export const KISI_ID = "https://korayoner.dev/#oner-koray";

export const KISI = {
  "@type": "Person",
  "@id": KISI_ID,
  name: "Koray Öner",
  url: "https://korayoner.dev/",
  jobTitle: "Yazılım Geliştirici",
  alternateName: "Koray Oner",
  identifier: "https://orcid.org/0009-0005-8730-3577",
  sameAs: [
    "https://orcid.org/0009-0005-8730-3577",
    "https://ssrn.com/author=13261728",
    "https://ideas.repec.org/f/pko1242.html",
    "https://figshare.com/authors/Koray_ner/26062677",
    "https://independent.academia.edu/Koray%C3%96ner3",
    "https://github.com/onerkoray",
    "https://www.linkedin.com/in/korayoner/",
    "https://www.xing.com/profile/Koray_Oener015108",
    "https://osf.io/7y3tn/",
    "https://www.webofscience.com/wos/author/record/RJD-0222-2026",
    "https://growkudos.com/profile/Koray_%C3%96ner",
    "https://www.scienceopen.com/user?vid=db6f9024-218f-4037-983c-3adfa915a742",
  ],
};

export const KISI_REF = { "@id": KISI_ID };
