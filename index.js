let isLoading = false;

function toggleMenu() {
  const bentoMenu = document.querySelector(".bento-menu");
  const showMenu = document.querySelector(".show__menu");

  const isOpen = bentoMenu.classList.contains("active");
  bentoMenu.classList.toggle("active");
  showMenu.classList.toggle("active");

  // Prevents background scrolling
  document.body.style.overflow = isOpen ? "auto" : "hidden";
}

let knownSets = [];
let knownRarities = [];
// Used for non exact input from the user, API "Chilling Reign", user: "chilling reign"
async function fetchSetsRarities() {
  try {
    const cachedSets = localStorage.getItem("knownSets");
    const cachedRarities = localStorage.getItem("knownRarities");

    if (cachedSets && cachedRarities) {
      knownSets = JSON.parse(cachedSets);
      knownRarities = JSON.parse(cachedRarities);
      // console.log("Loaded sets/rarities from localStorage.");
      return;
    }

    const [setsRes, raritiesRes] = await Promise.all([
      fetch("https://api.pokemontcg.io/v2/sets"),
      fetch("https://api.pokemontcg.io/v2/rarities"),
    ]);

    const setsData = await setsRes.json();
    const raritiesData = await raritiesRes.json();

    // Lowercase for comparison
    knownSets = setsData.data.map((set) => set.name.toLowerCase().trim());
    knownRarities = raritiesData.data.map((rarity) =>
      rarity.toLowerCase().trim()
    );

    localStorage.setItem("knownSets", JSON.stringify(knownSets));
    localStorage.setItem("knownRarities", JSON.stringify(knownRarities));
  } catch (err) {
    console.error("Failed to fetch sets/rarities from API:", err);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (isLoading) return;
  isLoading = true;

  const jump = document.getElementById("jumpingPokemon");
  if (jump) jump.classList.add("loading");

  const links = document.querySelector(".nav__links--wrapper");
  const searchInput = document.getElementById("search__input");
  const searchButton = document.querySelector(".home__btn");
  const fetchTitle = document.querySelector(".header__subtitle");
  const originalText = fetchTitle?.innerHTML || "";
  const image = document.querySelector(".header__img");

  // IF STATEMENTS USED; for catching classes that don't exist in cards.html
  // while this index.js file is being shared by both index.html and cards.html

  // Disable UI during initial loading
  if (links) links.classList.add("disabled");
  if (searchInput) searchInput.disabled = true;
  if (searchButton) {
    searchButton.classList.add("disabled");
    searchButton.disabled = true;
  }
  if (fetchTitle) fetchTitle.textContent = "Loading sets and rarities...";

  await fetchSetsRarities(); // waits for knownSets/knownRarities

  // Enable UI once ready
  if (jump) jump.classList.remove("loading");
  isLoading = false;

  if (links) links.classList.remove("disabled");
  if (searchInput) searchInput.disabled = false;
  if (searchButton) {
    searchButton.classList.remove("disabled");
    searchButton.disabled = false;
  }
  if (fetchTitle) fetchTitle.innerHTML = originalText;
  if (image) image.classList.add("pop-up");

  // For when a search is passed through home, but the page is refreshed, clearing results
  if (window.location.pathname.endsWith("cards.html")) {
    // Detect if the page was reloaded/refreshed
    const navEntry = performance.getEntriesByType("navigation")[0];

    if (navEntry && navEntry.type === "reload") {
      // User refreshed the cards.html page, clear localStorage
      localStorage.removeItem("searchEle");
      localStorage.removeItem("searchSet");
      localStorage.removeItem("searchRarity");
    }
  }
});

// Checks when multiple words for set/rarity are used to find api
function extractKnownEle(userInput, knownList) {
  const lowerInput = userInput.toLowerCase();

  // Returns if it finds match for full input
  const fullMatch = knownList.find((item) =>
    lowerInput.includes(item.toLowerCase())
  );
  if (fullMatch) return fullMatch;

  // Returns if partial match (e.g., "chilling" for "Chilling Reign")
  const inputPartial = lowerInput.split(/\s+/);
  return (
    knownList.find((filler) => {
      const wordPartial = filler.toLowerCase().split(/\s+/);
      return wordPartial.some((word) => inputPartial.includes(word));
    }) || null
  );
}

function removeWordsAnyOrder(text, words) {
  // Removes all each word used for rarity and/or set before running name input
  words.forEach((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "gi");
    text = text.replace(regex, " ");
  });
  return text.replace(/\s+/g, " ").trim();
}

function handleSearch() {
  const rawInput = document.getElementById("search__input").value.trim();
  if (!rawInput) return;

  // Waits for sets/rarities to load
  if (knownSets.length === 0 || knownRarities.length === 0) {
    console.warn("Waiting for knownSets/knownRarities to load...");
  }

  const inputLow = rawInput.toLowerCase();
  let rarity = null;
  let set = null;

  // Needed for matching the longer strings first
  // Such as rarity:"secret rare" not rarity:"rare"
  const sortedRarities = [...knownRarities].sort((a, b) => b.length - a.length);
  const sortedSets = [...knownSets].sort((a, b) => b.length - a.length);

  // [...] makes a shallow copy, so it doesn't actually affect original array

  // Attempted to use for pokemon names specifically, i.e. pikachu is name and set name "detecitve pikachu"
  // BUT ISSUE with not doing fallback with single words for rarities
  // const singleWord = inputLow.split(/\s+/).length === 1;

  // Tries full matches first, order of words doesn't matter
  const matchedRarity = sortedRarities.find((rarityName) => {
    const rarityWords = rarityName.toLowerCase().split(/\s+/);
    return rarityWords.every((word) => inputLow.includes(word));
  });

  const matchedSet = sortedSets.find((setName) => {
    const setWords = setName.toLowerCase().split(/\s+/);
    return setWords.every((word) => inputLow.includes(word));
  });

  const nameWords = inputLow.split(/\s+/);

  // Matches for set/rarity when both contain word, e.g "secret"
  // Ternary for when input is a name and set and/or rarity, removes set/rarity
  if (matchedSet) {
    const setWords = matchedSet.toLowerCase().split(/\s+/);
    const isSetExactMatch =
      setWords.length === nameWords.length &&
      setWords.every((word) => nameWords.includes(word));
    set = isSetExactMatch ? matchedSet : null;
  }

  // In set.name:"secret wonders" and rarity:"rare secret"
  if (matchedRarity && (!set || matchedRarity.length > set.length)) {
    const rarityWords = matchedRarity.toLowerCase().split(/\s+/);
    const isRarityExactMatch =
      rarityWords.length === nameWords.length &&
      rarityWords.every((word) => nameWords.includes(word));
    rarity = isRarityExactMatch ? matchedRarity : null;
  }

  // Prevents overlapping matches like "secret", prioritizes rarity
  // Makes the new input cut out the words used for rarity
  // Checks partial match only if no full matches
  if (!rarity && !(set && inputLow.includes(set.toLowerCase()))) {
    const partialRarity = extractKnownEle(rawInput, knownRarities);
    if (partialRarity) rarity = partialRarity;
  }
  if (!set && !(rarity && inputLow.includes(rarity.toLowerCase()))) {
    let inputForSetMatch = rawInput;
    if (rarity) {
      const rarityWords = rarity.toLowerCase().split(/\s+/);
      const regexExcludeRarity = new RegExp(
        `\\b(${rarityWords.join("|")})\\b`,
        "gi"
      );
      inputForSetMatch = inputForSetMatch
        .replace(regexExcludeRarity, "")
        .trim();
    }
    const partialSet = extractKnownEle(inputForSetMatch, knownSets);
    if (partialSet) set = partialSet;
  }

  // Used for any part of the input that's not set/rarity
  // Passes it as the name
  let name = rawInput;

  if (set) {
    const setWords = set.split(/\s+/);
    name = removeWordsAnyOrder(name, setWords);
  }

  if (rarity) {
    const rarityWords = rarity.split(/\s+/);
    name = removeWordsAnyOrder(name, rarityWords);
  }

  if (name.length === 0) name = null;

  if (!name && !set && !rarity) {
    return alert("Could not determine what to search for.");
  }

  // // DEBUG
  // console.log("Matched Set:", set);
  // console.log("Matched Rarity:", rarity);
  // console.log("Cleaned Name:", name);

  // Set or clear relevant localStorage
  if (name) localStorage.setItem("searchEle", name);
  else localStorage.removeItem("searchEle");
  if (set) localStorage.setItem("searchSet", set);
  else localStorage.removeItem("searchSet");
  if (rarity) localStorage.setItem("searchRarity", rarity);
  else localStorage.removeItem("searchRarity");

  // Due to being shared file, checks if already on the cards page
  if (!window.location.href.includes("cards.html")) {
    window.location.href = "cards.html";
  } else {
    searchCards(name, set, rarity, rawInput);
  }
}
