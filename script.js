/* CSUN Map Quiz: double-click the map where you think each place is. */

//Set to true to print double-clicked coordinates in the console (for tuning boxes)
const SHOW_COORDS = false;
//Name used to store the high score in the browser
const BEST_KEY = "csunMapQuizBest";

//Each location: name, center point, and half the box size in degrees
const locations = [
  { name: "University Library (Oviatt)", lat: 34.23999, lng: -118.52932, h: 0.0005, w: 0.0008 },
  { name: "Student Recreation Center", lat: 34.23988, lng: -118.52492, h: 0.0006, w: 0.0008 },
  { name: "Jacaranda Hall", lat: 34.24112, lng: -118.52893, h: 0.0005, w: 0.0008 },
  { name: "Bayramian Hall", lat: 34.24034, lng: -118.53131, h: 0.0004, w: 0.0006 },
  { name: "The Soraya", lat: 34.23601, lng: -118.52857, h: 0.0005, w: 0.0006 }
];

//Game state
const game = {
  map: null,
  playing: false,
  round: 0,
  score: 0,
  startTime: 0,
  timerId: null,
  boxes: []
};

//Called by the Google Maps script once it has loaded
function initMap() {
  //Create the map inside the #map element, centered on CSUN
  game.map = new google.maps.Map(document.getElementById("map"), {
    center: { lat: 34.2388, lng: -118.5282 },
    zoom: 16,
    mapTypeId: "satellite",          //no labels, so no free answers
    tilt: 0,
    disableDefaultUI: true,          //hides zoom and other controls
    disableDoubleClickZoom: true,
    gestureHandling: "none",         //no dragging, pinching or scroll zoom
    keyboardShortcuts: false,
    clickableIcons: false
  });

  //Run handleGuess every time the map is double-clicked
  game.map.addListener("dblclick", handleGuess);
  $("#prompt").text("Press Start, then double-click each place on the map.");
  $("#start").prop("disabled", false);
}

//Google calls this if the API key is rejected
function gm_authFailure() {
  $("#prompt").text("Google Maps rejected the API key. Check it in config.js.");
  $("#start").prop("disabled", true);
}

//Reset everything and begin a new game
function startGame() {
  //Remove the colored boxes from the last game
  game.boxes.forEach(function (box) {
    box.setMap(null);
  });
  game.boxes = [];
  //Reset the game values
  game.round = 0;
  game.score = 0;
  game.playing = true;
  game.startTime = Date.now();

  //Restart the timer and update it every 100 milliseconds
  clearInterval(game.timerId);
  game.timerId = setInterval(function () {
    $("#time").text(elapsedSeconds().toFixed(1) + "s");
  }, 100);

  //Clear the old answers and lock the Start button
  $("#log").empty();
  $("#score").text("0/" + locations.length);
  $("#start").prop("disabled", true);
  askQuestion();
}

//Seconds since the game started
function elapsedSeconds() {
  return (Date.now() - game.startTime) / 1000;
}

//Show the name of the current location
function askQuestion() {
  $("#prompt").text("Double-click on: " + locations[game.round].name);
}

//Check a double-click against the current location's box
function handleGuess(event) {
  if (SHOW_COORDS) {
    console.log(event.latLng.toString());
  }
  //Ignore double-clicks when no game is running
  if (!game.playing) {
    return;
  }

  //Build the edges of the correct area from its center and size
  const place = locations[game.round];
  const bounds = {
    north: place.lat + place.h,
    south: place.lat - place.h,
    east: place.lng + place.w,
    west: place.lng - place.w
  };
  //Check if the double-click landed inside that area
  const isCorrect = new google.maps.LatLngBounds(
    { lat: bounds.south, lng: bounds.west },
    { lat: bounds.north, lng: bounds.east }
  ).contains(event.latLng);

  //Add a point for a correct guess
  if (isCorrect) {
    game.score++;
  }
  showBox(bounds, isCorrect);

  //Add the result to the answer list
  $("<li>")
    .addClass(isCorrect ? "correct" : "wrong")
    .text(place.name + (isCorrect ? ": correct!" : ": wrong"))
    .appendTo("#log");
  $("#score").text(game.score + "/" + locations.length);

  //Move to the next location, or end after the last one
  game.round++;
  const feedback = isCorrect ? "Your answer is correct! " : "Sorry, wrong location. ";
  if (game.round < locations.length) {
    $("#prompt").text(feedback + "Next, double-click on: " + locations[game.round].name);
  } else {
    endGame(feedback);
  }
}

//Draw the correct area in green or red, with a short flashing animation
function showBox(bounds, isCorrect) {
  //Green for correct, red for wrong
  const color = isCorrect ? "#2ecc55" : "#ff2d2d";
  const box = new google.maps.Rectangle({
    map: game.map,
    bounds: bounds,
    strokeColor: color,
    strokeWeight: 3,
    fillColor: color,
    fillOpacity: 0.4,
    clickable: false                 //lets double-clicks reach the map
  });
  //Save the box so it can be removed later
  game.boxes.push(box);

  //Flash the box by switching its opacity
  let flashes = 0;
  const flash = setInterval(function () {
    flashes++;
    box.setOptions({ fillOpacity: flashes % 2 ? 0.8 : 0.4 });
    if (flashes === 6) {
      clearInterval(flash);
    }
  }, 150);
}

//Stop the timer, report the total and update the high score
function endGame(feedback) {
  const time = elapsedSeconds();
  game.playing = false;
  clearInterval(game.timerId);
  $("#time").text(time.toFixed(1) + "s");

  //A higher score wins; a tie goes to the faster time
  const best = loadBest();
  const isRecord = !best || game.score > best.score ||
    (game.score === best.score && time < best.time);
  if (isRecord) {
    saveBest({ score: game.score, time: time });
  }

  $("#prompt").text(feedback + "You got " + game.score + " out of " +
    locations.length + " correct." + (isRecord ? " New high score!" : ""));
  $("#start").text("Play again").prop("disabled", false);
}

//Read the saved high score, if there is one
function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY));
  } catch (error) {
    return null;
  }
}

//Store the new high score and display it
function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch (error) {
    console.warn("Could not save the high score.", error);
  }
  showBest(best);
}

//Show the high score in the header
function showBest(best) {
  if (best) {
    $("#best").text(best.score + "/" + locations.length + " in " + best.time.toFixed(1) + "s");
  }
}

//Load Google Maps using the key from config.js; it calls initMap when ready
function loadGoogleMaps() {
  if (typeof CONFIG === "undefined") {
    $("#prompt").text("Missing config.js. Copy config.example.js and add your API key.");
    return;
  }
  $("<script>", {
    src: "https://maps.googleapis.com/maps/api/js?callback=initMap&key=" +
      encodeURIComponent(CONFIG.MAPS_API_KEY),
    async: true
  }).each(function () {
    document.head.appendChild(this);
  });
}

//Set up the page once the HTML has loaded
$(function () {
  loadGoogleMaps();
  showBest(loadBest());
  $("#start").on("click", startGame);
});