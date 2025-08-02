function throttle(func, delay) {
  // Pulls the API after a delayed time when cahnging the filter result
  let lastCall = 0;
  let timeout = null;
  return function (...args) {
    const now = Date.now();
    const remaining = delay - (now - lastCall);

    if (remaining <= 0) {
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
      lastCall = now;
      func(...args);
    } else if (!timeout) {
      timeout = setTimeout(() => {
        lastCall = Date.now();
        timeout = null;
        func(...args);
      }, remaining);
    }
  };
}

const throttledSearchCards = throttle(searchCards, 1000);

document.addEventListener("DOMContentLoaded", async () => {

  await fetchSetsRarities(); // waits for knownSets/knownRarities

  // Clears localStorage of searches on page refresh
  // localStorage.removeItem("searchEle");
  // localStorage.removeItem("searchSet");
  // localStorage.removeItem("searchRarity");

  // Changes the input of the slider
  const minInput = document.getElementById("minSlider");
  const maxInput = document.getElementById("maxSlider");

  const minHandle = document.getElementById("minHandle");
  const maxHandle = document.getElementById("maxHandle");
  const bar = document.getElementById("sliderBar");

  const minValText = document.getElementById("minVal");
  const maxValText = document.getElementById("maxVal");

  function updateSliderUI() {
    const min = parseInt(minInput.value);
    const max = parseInt(maxInput.value);

    const minPercent = (min / 10000) * 100;
    const maxPercent = (max / 10000) * 100;

    minHandle.style.left = `${minPercent}%`;
    maxHandle.style.left = `${maxPercent}%`;

    bar.style.left = `${minPercent}%`;
    bar.style.width = `${maxPercent - minPercent}%`;

    minValText.textContent = min.toLocaleString();
    maxValText.textContent = max.toLocaleString();
  }

  // Update from handle drag
  function attachDrag(handle, input) {
    handle.onmousedown = function (event) {
      event.preventDefault();
      document.body.style.userSelect = "none";

      document.onmousemove = function (event) {
        const sliderWidth = handle.parentElement.offsetWidth;
        const sliderLeft = handle.parentElement.getBoundingClientRect().left;
        let position = ((event.clientX - sliderLeft) / sliderWidth) * 100;
        position = Math.min(Math.max(position, 0), 100);
        const val = Math.round((position / 100) * 10000);
        input.value = val;

        if (minInput.valueAsNumber > maxInput.valueAsNumber) {
          if (input === minInput) {
            minInput.value = maxInput.value;
          } else {
            maxInput.value = minInput.value;
          }
        }

        updateSliderUI();
      };
      document.onmouseup = function () {
        document.onmousemove = null;
        document.onmouseup = null;
        document.body.style.userSelect = "";
        throttledSearchCards();
      };
    };
  }

  attachDrag(minHandle, minInput);
  attachDrag(maxHandle, maxInput);
  updateSliderUI();

  const jump = document.getElementById("jumpingPokemon");
  if (!jump) {
    return console.error("#jumpingPokemon not found in DOM");
  }

  const existingName = localStorage.getItem("searchEle");
  const existingSet = localStorage.getItem("searchSet");
  const existingRarity = localStorage.getItem("searchRarity");

  if (existingName || existingSet || existingRarity) {
    // Call with explicit parameters to avoid relying on internal fallback
    searchCards(existingName, existingSet, existingRarity);
  }
});

function updatePriceDisplay() {
  // Changes the display price of the grey values under the slider
  const minVal = document.getElementById("minPrice").value;
  const maxVal = document.getElementById("maxPrice").value;

  document.getElementById("minPrice").textContent =
    parseFloat(minVal).toLocaleString();
  document.getElementById("maxPrice").textContent =
    parseFloat(maxVal).toLocaleString();
}

async function searchCards(cardName = null, setName = null, rarity = null, userInput = null) {
  if (isLoading) return; // catches the code from running multiple times causing same 9 results multiple times
  isLoading = true;

  const jump = document.getElementById("jumpingPokemon");
  if (jump) jump.classList.add("loading");

  const result = document.querySelector(".filter__title");
  const cardContainer = document.getElementById("card-container");

  const name = cardName || localStorage.getItem("searchEle");
  const set = setName || localStorage.getItem("searchSet");
  const rare = rarity || localStorage.getItem("searchRarity");

  if (!name && !set && !rare) {
    result.textContent = "No search parameters provided.";
    isLoading = false;
    return;
  }

  // API requires quotes for values containing spaces
  function quoteNeeded(value) {
    return /\s/.test(value) ? `"${value}"` : value;
  }

  // Checks parameters puts into array then creates string for search
  let queryParts = [];
  if (name) queryParts.push(`name:${quoteNeeded(name)}`);
  if (set) queryParts.push(`set.name:${quoteNeeded(set)}`);
  if (rare) queryParts.push(`rarity:${quoteNeeded(rare)}`);
  const queryString = queryParts.join(" AND ");

  // userInput = null in function used purely for the search results, no other use
  let terms = userInput || [name, set, rare].filter(Boolean).join(" ");
  result.textContent = `Search results for "${terms}"...`;

  const templateCard = document.querySelector("#card__template .card");
  if (!templateCard) {
    cardContainer.innerHTML = `<p>Template not found.</p>`;
    isLoading = false;
    return;
  }

  const templateCardHTML = templateCard.outerHTML;
  cardContainer.innerHTML = "";

  const scrollTop = window.scrollY;

  const encodedQuery = encodeURIComponent(queryString);

  try {
    const cardsArray = await fetch(
      `https://api.pokemontcg.io/v2/cards?q=${encodedQuery}`,
      {
        headers: {
          "X-Api-Key": "c915f968-48ef-4703-a61e-1051482d4fac",
        },
      }
    );

    if (!cardsArray.ok) {
      throw new Error(`HTTP error! Status: ${cardsArray.status}`);
    }

    const cardData = await cardsArray.json();
    let cards = cardData.data;

    const minPrice = parseFloat(document.getElementById("minSlider").value);
    const maxPrice = parseFloat(document.getElementById("maxSlider").value);

    cards = cards.filter((card) => {
      const price = card.cardmarket?.prices?.averageSellPrice;
      return price !== undefined && price >= minPrice && price <= maxPrice;
    });

    const topCards = cards.slice(0, 9);

    if (topCards.length === 0) {
      result.textContent = `No cards found for "${queryString}".`;
      isLoading = false;
      return;
    }

    topCards.forEach((card) => {
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = templateCardHTML;
      const newCard = tempDiv.firstElementChild;

      newCard.querySelector(".card__image").src = card.images.large;
      newCard.querySelector(
        ".card__name"
      ).textContent = `${card.name} (${card.set.name})`;
      newCard.querySelector(".card__rarity").textContent = `${card.rarity}`;
      newCard.querySelector(".card__price").textContent = card.cardmarket
        ?.prices?.averageSellPrice
        ? `$${card.cardmarket.prices.averageSellPrice.toFixed(2)}`
        : `Price: N/A`;

      cardContainer.appendChild(newCard);
    });

    window.scrollTo({ top: scrollTop, behavior: "instant" });
  } catch (error) {
    console.error("Error fetching cards:", error);
    cardContainer.innerHTML =
      "<p>Something went wrong while fetching cards.</p>";
  } finally {
    jump.classList.remove("loading");
    isLoading = false;
  }

  console.log("QueryString:", queryString);
  console.log(
    "Fetching:",
    `https://api.pokemontcg.io/v2/cards?q=${encodedQuery}`
  );
}
