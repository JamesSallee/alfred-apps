// What to do when something's wrong: the dash's warning lights, roadside steps, and the Accord's Maintenance Minder.
// The Accord's lights are the old Accord app's (accord-garage, WarningLights.kt), written from its 2008 owner's
// manual, with the printed pages. The Forester's are written from Subaru's usual meanings for the 2015 model, so each
// has a search into its manual (js/manual.js) for the exact wording. Pure data and functions; nothing is stored.

/** urgency: stop (stop safely), check (get it seen soon), info (a reminder or just a state). */
export const URGENCY = { stop: "Stop safely", check: "Check soon", info: "Reminder" };

export const LIGHTS = {
  accord: [
    {
      "id": "oil",
      "name": "Low oil pressure",
      "urgency": "stop",
      "colour": "red",
      "looks": "An oil can with a drip from the spout",
      "meaning": "Oil pressure has dropped very low or been lost. It should never come on with the engine running. Serious engine damage is possible.",
      "steps": [
        "Safely pull off the road, shut off the engine and turn on the hazard lights.",
        "Let the car sit for a minute, then open the hood and check the oil level.",
        "If it's low, add oil to bring it to the full mark on the dipstick (5W-20).",
        "Start the engine and watch the light. If it doesn't go out within 10 seconds, turn the engine off and have the car towed."
      ],
      "caution": "Running the engine with low oil pressure can cause serious damage almost immediately. Turn it off as soon as you can safely stop.",
      "pages": "p. 56, 361",
      "q": "Low Oil Pressure Indicator",
      "keywords": "oil can lamp red engine pressure flashing"
    },
    {
      "id": "charging",
      "name": "Charging system",
      "urgency": "stop",
      "colour": "red",
      "looks": "A battery with + and − marks",
      "meaning": "The battery is not being charged. The car is running on what's left in the battery.",
      "steps": [
        "Turn off every electrical accessory you can (A/C, fan, radio, heated seats) and avoid the power windows.",
        "Keep the engine running. Restarting it drains the battery quickly.",
        "Drive straight to a service station or garage for help."
      ],
      "pages": "p. 56, 361",
      "q": "Charging System Indicator",
      "keywords": "battery alternator red electrical"
    },
    {
      "id": "brake",
      "name": "Parking brake and brake system",
      "urgency": "stop",
      "colour": "red",
      "word": "BRAKE",
      "looks": "The word BRAKE",
      "meaning": "With the parking brake on, it's a reminder to release it (a beeper sounds if you drive with it on). If it stays on with the parking brake fully released, or comes on while driving, there may be a problem with the brakes. The brake fluid is probably low.",
      "steps": [
        "Make sure the parking brake is fully released.",
        "If it's still on, press lightly on the brake pedal. If the pedal feels normal, check the brake fluid level at your next stop. If it's low, have the brakes checked for leaks or worn pads.",
        "If the pedal sinks farther than usual or feels soft, slow down by shifting to a lower gear, pull over when safe, and have the car towed.",
        "If the ABS and VSA lights come on along with it, have the car inspected right away."
      ],
      "normal": "Comes on when you turn the ignition to ON (II) and whenever the parking brake is set.",
      "caution": "With a soft pedal you only have braking at two wheels and need much more distance to stop.",
      "pages": "p. 57, 363",
      "q": "Brake System Indicator",
      "keywords": "parking brake handbrake fluid red exclamation"
    },
    {
      "id": "srs",
      "name": "Supplemental restraint system (airbags)",
      "urgency": "check",
      "colour": "red",
      "word": "SRS",
      "looks": "The letters SRS",
      "meaning": "A possible problem with the airbags or seat belt tensioners. It also covers the side airbags, the passenger's side airbag cutoff, side curtain airbags, the driver's seat position sensor and the front passenger weight sensors.",
      "steps": [
        "Have the car checked by a dealer as soon as possible if it stays on after starting, comes on or flashes while driving, or doesn't come on at all at ON (II)."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "caution": "The airbags and tensioners may not work in a crash while this light is warning you.",
      "pages": "p. 29, 57",
      "q": "SRS Indicator",
      "keywords": "airbag air bag srs person seat belt tensioner"
    },
    {
      "id": "mil",
      "name": "Malfunction indicator lamp (check engine)",
      "urgency": "check",
      "colour": "amber",
      "looks": "An engine outline",
      "meaning": "One of the engine's emissions control systems may have a problem. You may feel no difference, but it can cost fuel economy and raise emissions, and continued driving may cause serious damage. With the automatic, it may come on together with a flashing D.",
      "steps": [
        "If you just refueled, the fuel cap may be loose or missing. Tighten it until it clicks at least once. The light takes several days of normal driving to go off.",
        "Otherwise, or if the light comes back repeatedly, have the car checked by a dealer as soon as possible."
      ],
      "normal": "At ON (II) it stays on for about 20 seconds. If it then blinks five times, the emissions readiness codes aren't set yet (after a battery disconnect); don't take an emissions test until it just goes off.",
      "caution": "Driving on with this light on can damage the emissions controls and the engine.",
      "pages": "p. 56, 362",
      "q": "Malfunction Indicator Lamp",
      "keywords": "check engine cel mil engine light emissions amber yellow orange gas cap"
    },
    {
      "id": "abs",
      "name": "Anti-lock brakes (ABS)",
      "urgency": "check",
      "colour": "amber",
      "word": "ABS",
      "looks": "The letters ABS in a circle",
      "meaning": "There's a problem with the ABS. You still have normal braking, but no anti-lock function.",
      "steps": [
        "Have the car checked by a dealer.",
        "If the BRAKE and VSA lights are on with it, have it inspected right away."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "pages": "p. 58",
      "q": "Anti-lock Brake System",
      "keywords": "abs antilock brakes amber"
    },
    {
      "id": "vsa",
      "name": "VSA system",
      "urgency": "check",
      "colour": "amber",
      "word": "VSA",
      "looks": "The letters VSA",
      "meaning": "There's a problem with Vehicle Stability Assist. You still have normal driving, braking and cornering, but no traction and stability help.",
      "steps": [
        "Pull over when it's safe and turn the engine off.",
        "Restart the engine to reset the system.",
        "If the light stays on or comes back while driving, have the VSA checked by a dealer."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "pages": "p. 62, 282",
      "q": "VSA System Indicator",
      "keywords": "vsa stability traction control amber"
    },
    {
      "id": "vsa_active",
      "name": "VSA activation",
      "urgency": "info",
      "colour": "amber",
      "looks": "A car with two wavy skid lines behind it",
      "meaning": "Flashing: VSA is working to control wheel spin or a skid. Steady: you've turned VSA off with the switch under the driver's side vent. Steady with the VSA light: a problem with the VSA.",
      "steps": [
        "If it's flashing, ease off and drive for the conditions.",
        "If it's on steadily and you didn't mean to turn VSA off, press and hold the VSA OFF switch until it beeps. VSA also turns back on every time you start the engine."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "pages": "p. 62, 282–283",
      "q": "VSA Activation Indicator",
      "keywords": "skid slip traction vsa off car squiggle wavy"
    },
    {
      "id": "low_tire",
      "name": "Low tire pressure",
      "urgency": "check",
      "colour": "amber",
      "looks": "A tire cross-section (horseshoe) with an ! inside",
      "meaning": "One or more tires are significantly low on pressure. Cold weather can also set it off when the tires were filled in a warm place.",
      "steps": [
        "Pull to the side of the road when it's safe and find which tire is low.",
        "If you can safely drive a short way, go slowly to a station and fill to 32 psi front and rear (cold).",
        "If it's flat, fit the compact spare. The light stays on with the spare fitted; that's normal.",
        "If two or more tires are low, call a tow.",
        "If it won't go out after filling the tires, have the dealer check the system."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "caution": "Don't use a can of puncture sealant; it ruins the pressure sensor inside the tire.",
      "pages": "p. 59, 284–286",
      "q": "Low Tire Pressure Indicator",
      "keywords": "tpms tire tyre pressure flat horseshoe exclamation amber"
    },
    {
      "id": "tpms",
      "name": "Tire pressure monitoring system (TPMS)",
      "urgency": "check",
      "colour": "amber",
      "word": "TPMS",
      "looks": "The letters TPMS",
      "meaning": "There's a problem with the tire pressure monitoring system, so it has stopped watching the tires. The low tire pressure light won't warn you while this is on. It also comes on after driving several miles on the compact spare.",
      "steps": [
        "Check all four tires with a gauge until it's fixed (32 psi cold).",
        "If you're not on the spare, have the dealer check the system. The original sensors are about 18 years old, and worn-out sensor batteries are a common cause at that age."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "pages": "p. 59, 285",
      "q": "TPMS Indicator",
      "keywords": "tpms sensor tire tyre amber"
    },
    {
      "id": "d_flash",
      "name": "D indicator flashing",
      "urgency": "check",
      "colour": "green",
      "word": "D",
      "looks": "The D in the gear position display, blinking",
      "meaning": "A possible problem in the transmission. If the check-engine light is on with it, there's a problem with the transmission control system.",
      "steps": [
        "Avoid rapid acceleration.",
        "Have the transmission checked by a dealer as soon as possible."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "pages": "p. 273",
      "q": "Shift Lever Position Indicators",
      "keywords": "transmission gear drive d flashing blinking automatic"
    },
    {
      "id": "low_fuel",
      "name": "Low fuel",
      "urgency": "check",
      "colour": "amber",
      "looks": "A fuel pump",
      "meaning": "Time to refuel soon. About 2.8 US gal (10.5 L) is left when it comes on.",
      "steps": [
        "Fill up with regular unleaded (87 octane or higher)."
      ],
      "pages": "p. 60",
      "q": "Low Fuel Indicator",
      "keywords": "gas fuel pump empty amber"
    },
    {
      "id": "fuel_cap",
      "name": "CHECK FUEL CAP message",
      "urgency": "check",
      "colour": "amber",
      "word": "CHECK FUEL CAP",
      "looks": "The words CHECK FUEL CAP in the information display",
      "meaning": "The fuel cap is loose or missing; the system sees it as an evaporative leak.",
      "steps": [
        "Turn the engine off and make sure the cap is there.",
        "Loosen it, then tighten until it clicks at least once.",
        "The message shows at each start until the system clears it after several days of normal driving."
      ],
      "pages": "p. 67, 251",
      "q": "Check Fuel Cap Message",
      "keywords": "gas cap fuel cap message display"
    },
    {
      "id": "minder",
      "name": "Maintenance Minder",
      "urgency": "info",
      "colour": "amber",
      "looks": "A wrench",
      "meaning": "It's time for scheduled maintenance. The main and sub items show in the information display.",
      "steps": [
        "Read the code in the information display (for example B13) and type it in the Log sheet's Minder box: it says what each part means and ticks the jobs.",
        "It goes off when the Minder is reset after the service."
      ],
      "normal": "Comes on for a few seconds at ON (II) when service is due.",
      "pages": "p. 61, 297",
      "q": "Maintenance Minder",
      "keywords": "wrench spanner service maintenance oil life amber"
    },
    {
      "id": "seat_belt",
      "name": "Seat belt reminder",
      "urgency": "info",
      "colour": "red",
      "looks": "A seated person wearing a seat belt",
      "meaning": "The driver or front passenger hasn't buckled up. A beeper sounds and the light flashes, then flashes again at intervals while driving.",
      "steps": [
        "Fasten your seat belt and have your front passenger fasten theirs."
      ],
      "pages": "p. 17, 56",
      "q": "Seat Belt Reminder",
      "keywords": "seatbelt belt person red beeper chime"
    },
    {
      "id": "side_airbag_off",
      "name": "Side airbag off",
      "urgency": "info",
      "colour": "amber",
      "word": "SIDE AIRBAG OFF",
      "looks": "The words SIDE AIRBAG OFF",
      "meaning": "The front passenger's side airbag has been shut off because the passenger is leaning into its path. It does not mean there's a problem.",
      "steps": [
        "Have the passenger sit upright. The airbag turns back on and the light goes out after a short delay.",
        "If it doesn't come on at ON (II), stays on, or comes on with nobody in the seat, have the system checked."
      ],
      "normal": "Comes on for a few seconds when you turn the ignition to ON (II), then goes off.",
      "pages": "p. 29, 57",
      "q": "Side Airbag Off Indicator",
      "keywords": "side airbag off passenger amber"
    },
    {
      "id": "passenger_airbag_off",
      "name": "Passenger airbag off",
      "urgency": "info",
      "colour": "amber",
      "word": "PASSENGER AIRBAG OFF",
      "looks": "The words PASSENGER AIRBAG OFF, in the center of the dashboard",
      "meaning": "The weight sensors detect about 65 lb (29 kg) or less on the front passenger seat, so the front passenger airbag is off. It does not mean there's a problem. It can flicker if the weight is near the cutoff.",
      "steps": [
        "For an adult or teenager in front: move the seat all the way back, sit upright and wear the belt properly.",
        "If it's on with an adult in the seat or nobody there, remove anything under the seat, hanging on it, in the seat-back pocket or touching the back of the seat.",
        "If nothing is in the way, have it checked by a dealer as soon as possible."
      ],
      "pages": "p. 26, 30",
      "q": "Passenger Airbag Off Indicator",
      "keywords": "passenger airbag off weight child dashboard"
    },
    {
      "id": "immobilizer",
      "name": "Immobilizer",
      "urgency": "info",
      "colour": "green",
      "looks": "A key",
      "meaning": "Blinking means the car doesn't recognize the key's coding, so the fuel system is disabled and the engine won't start.",
      "steps": [
        "Turn the key to LOCK (0), take it out, put it back in and turn to ON (II) again.",
        "Keep other immobilizer keys and metal key chains away from the ignition.",
        "If you've lost the key or it still won't start, contact a dealer."
      ],
      "normal": "Comes on briefly at ON (II), then goes off with a properly coded key.",
      "pages": "p. 58, 78",
      "q": "Immobilizer System Indicator",
      "keywords": "key immobiliser wont start no start blinking green"
    },
    {
      "id": "security",
      "name": "Security system",
      "urgency": "info",
      "colour": "red",
      "looks": "A small red light that blinks",
      "meaning": "The security system is set. It starts blinking as soon as you lock up, and sets after 15 seconds.",
      "steps": [
        "If the system won't set, check the door and trunk open lights to see what isn't fully closed."
      ],
      "pages": "p. 61, 204",
      "q": "Security System Indicator",
      "keywords": "alarm security blinking red dot led"
    },
    {
      "id": "door",
      "name": "Door and trunk open",
      "urgency": "info",
      "colour": "red",
      "looks": "A car seen from above with a door or the trunk lid open",
      "meaning": "A door or the trunk isn't closed tightly.",
      "steps": [
        "Close the door or trunk shown firmly."
      ],
      "normal": "All of them come on for a few seconds at ON (II).",
      "pages": "p. 61",
      "q": "Door and Trunk Open Indicator",
      "keywords": "door trunk boot open ajar car"
    },
    {
      "id": "turn",
      "name": "Turn signals and hazards",
      "urgency": "info",
      "colour": "green",
      "looks": "Green arrows pointing left and right",
      "meaning": "Your turn signal or the hazard lights are on. If an arrow doesn't blink or blinks fast, a turn signal bulb is probably burned out.",
      "steps": [
        "Replace a burned-out bulb soon so other drivers can see you signal."
      ],
      "pages": "p. 58, 324, 326",
      "q": "Turn Signal and Hazard Warning Indicators",
      "keywords": "arrow blinker indicator hazard green fast blinking"
    },
    {
      "id": "lights_on",
      "name": "Lights on",
      "urgency": "info",
      "colour": "green",
      "looks": "Two small lamps facing away from each other",
      "meaning": "The exterior lights are on, either from the switch or because AUTO turned them on. If it stays on after you switch the ignition off, the lights are still on, and a chime sounds when you open the driver's door.",
      "steps": [
        "Turn the lights off when you park so the battery doesn't go flat."
      ],
      "pages": "p. 60",
      "q": "Lights On Indicator",
      "keywords": "headlights parking lights auto green"
    },
    {
      "id": "high_beam",
      "name": "High beams",
      "urgency": "info",
      "colour": "blue",
      "looks": "A blue headlamp with straight beams",
      "meaning": "The high beams are on.",
      "steps": [
        "Dip them for oncoming traffic."
      ],
      "pages": "p. 60",
      "q": "High Beam Indicator",
      "keywords": "brights headlights high beam blue"
    },
    {
      "id": "cruise_main",
      "name": "Cruise main",
      "urgency": "info",
      "colour": "amber",
      "word": "CRUISE MAIN",
      "looks": "The words CRUISE MAIN",
      "meaning": "Cruise control is switched on with the CRUISE button, ready to set.",
      "steps": [
        "Press CRUISE again to switch it off."
      ],
      "pages": "p. 62, 210–211",
      "q": "Cruise Main Indicator",
      "keywords": "cruise control main"
    },
    {
      "id": "cruise_control",
      "name": "Cruise control",
      "urgency": "info",
      "colour": "green",
      "word": "CRUISE CONTROL",
      "looks": "The words CRUISE CONTROL",
      "meaning": "A cruising speed is set.",
      "steps": [
        "Tap the brake or press CANCEL to stop cruising."
      ],
      "pages": "p. 62, 210–211",
      "q": "Cruise Control Indicator",
      "keywords": "cruise control set speed"
    }
  ],
  forester: [
    {
      "id": "oil",
      "name": "Oil pressure warning",
      "urgency": "stop",
      "colour": "red",
      "looks": "An oil can with a drip",
      "meaning": "Oil pressure is too low. Running on can wreck the engine in moments.",
      "steps": [
        "Pull over safely and switch the engine off.",
        "After a few minutes, check the oil level on the dipstick and top up with 0W-20 if it's low.",
        "If the level is fine, or the light stays on after topping up, don't drive: call for a tow."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "oil pressure warning light",
      "keywords": "oil can red engine pressure"
    },
    {
      "id": "charge",
      "name": "Charge warning",
      "urgency": "stop",
      "colour": "red",
      "looks": "A battery with + and − marks",
      "meaning": "The alternator isn't charging the battery. The car is living on what's left in it.",
      "steps": [
        "Switch off everything you can: fan, heated seats, radio.",
        "Don't switch the engine off until you're somewhere safe: it may not restart.",
        "Drive straight to a garage, or stop and call for help."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "charge warning light",
      "keywords": "battery alternator red electrical"
    },
    {
      "id": "temp",
      "name": "Coolant temperature",
      "urgency": "stop",
      "colour": "red",
      "looks": "A thermometer in waves (blue when cold, red when hot)",
      "meaning": "Blue: the engine is still cold, so go gently until it goes out. Red, steady or flashing: the engine is overheating.",
      "steps": [
        "If it's red, pull over safely, idle for a minute, then switch off.",
        "Follow the Overheating steps in Roadside below.",
        "Blue is only a reminder: no action needed."
      ],
      "caution": "Never open the radiator cap on a hot engine.",
      "q": "coolant temperature",
      "keywords": "temperature thermometer hot cold blue red overheating"
    },
    {
      "id": "brake",
      "name": "Brake system warning",
      "urgency": "stop",
      "colour": "red",
      "word": "BRAKE",
      "looks": "The word BRAKE, or (!) in a circle",
      "meaning": "On with the parking brake set: just a reminder. On with it released: the brake fluid may be low or there's a fault in the brakes.",
      "steps": [
        "Make sure the parking brake is fully off.",
        "If it stays on, stop somewhere safe and check the brake fluid level.",
        "If the pedal feels soft or sinks, don't drive on: call for a tow."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "brake system warning light",
      "keywords": "brake parking handbrake fluid exclamation red"
    },
    {
      "id": "srs",
      "name": "Airbag (SRS) warning",
      "urgency": "check",
      "colour": "red",
      "looks": "A seated person with an airbag in front",
      "meaning": "A possible fault in the airbags or seat belt pretensioners. They may not work in a crash.",
      "steps": [
        "Have a Subaru dealer check it soon.",
        "It's also a fault if it doesn't come on at all when you switch on."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "SRS airbag system warning light",
      "keywords": "airbag air bag srs person seat belt pretensioner"
    },
    {
      "id": "check_engine",
      "name": "Check engine",
      "urgency": "check",
      "colour": "amber",
      "word": "CHECK ENGINE",
      "looks": "An engine outline, or the words CHECK ENGINE",
      "meaning": "A fault in the engine or emissions controls. Steady: get it checked soon. Flashing: the engine is misfiring, which can damage the catalytic converter.",
      "steps": [
        "If you've just filled up, check the fuel cap is on and tightened until it clicks; the light takes a few days of driving to go out.",
        "If it's flashing, ease off, avoid hard acceleration and get it checked as soon as you can.",
        "Otherwise book it in soon; a parts shop can read the code for free."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "check engine warning light malfunction indicator",
      "keywords": "check engine cel mil emissions amber yellow orange gas cap"
    },
    {
      "id": "abs",
      "name": "ABS warning",
      "urgency": "check",
      "colour": "amber",
      "word": "ABS",
      "looks": "The letters ABS in a circle",
      "meaning": "The anti-lock brakes have a fault. Normal braking still works, without the anti-lock.",
      "steps": [
        "Brake gently and leave more room.",
        "Have it checked. If the BRAKE light is on with it, stop and call for help."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "ABS warning light",
      "keywords": "abs antilock brakes amber"
    },
    {
      "id": "awd",
      "name": "AWD warning",
      "urgency": "check",
      "colour": "amber",
      "word": "AWD",
      "looks": "The letters AWD",
      "meaning": "A fault in the all-wheel-drive system. Flashing usually means the tyres aren't matched (a different size, or one very low or worn), which strains the drivetrain.",
      "steps": [
        "Check the tyres: all four should be the same size and pressure, and similarly worn.",
        "If you're on the space-saver spare, drive gently and get the tyre sorted.",
        "If it stays on, have the AWD checked soon."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "AWD warning light",
      "keywords": "awd all wheel drive four 4wd amber"
    },
    {
      "id": "cvt_temp",
      "name": "CVT oil temperature",
      "urgency": "stop",
      "colour": "amber",
      "word": "AT OIL TEMP",
      "looks": "The words AT OIL TEMP",
      "meaning": "The CVT fluid is too hot, usually from towing, a long climb or stop-start in the heat. Flashing at start-up means a fault in the transmission.",
      "steps": [
        "Pull over safely and let the engine idle in Park until it goes out.",
        "If it flashes, or keeps coming back, have the transmission checked."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "AT OIL TEMP warning light",
      "keywords": "cvt transmission gearbox oil temp hot automatic"
    },
    {
      "id": "vdc",
      "name": "Vehicle Dynamics Control",
      "urgency": "info",
      "colour": "amber",
      "looks": "A car with wavy skid lines behind it",
      "meaning": "Flashing: stability control is working to stop a skid. Steady: there's a fault in VDC (the car still drives and brakes normally).",
      "steps": [
        "If it's flashing, ease off and drive for the conditions.",
        "If it's on steady, drive carefully and have it checked."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "vehicle dynamics control warning light",
      "keywords": "vdc skid slip traction stability car squiggle wavy"
    },
    {
      "id": "vdc_off",
      "name": "VDC off",
      "urgency": "info",
      "colour": "amber",
      "word": "OFF",
      "looks": "The skid car with the word OFF",
      "meaning": "Stability control has been switched off with the button.",
      "steps": [
        "Press the VDC OFF button to switch it back on; it also comes back on at every start."
      ],
      "q": "VDC OFF indicator",
      "keywords": "vdc off traction stability button"
    },
    {
      "id": "tyre",
      "name": "Low tyre pressure",
      "urgency": "check",
      "colour": "amber",
      "looks": "A tyre cross-section (horseshoe) with ! inside",
      "meaning": "Steady: one or more tyres are low. Flashing for about a minute, then steady: the tyre pressure system itself has a fault.",
      "steps": [
        "Stop somewhere safe and look at all four tyres.",
        "Pump them up to the pressures on the driver's door-jamb label (cold).",
        "If one is flat, use the Flat tyre steps below.",
        "If it flashes then stays on, check the tyres with a gauge until the system is fixed."
      ],
      "caution": "Cold weather alone can set it off; pressures drop about 1 psi for every 10°F.",
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "tire pressure monitoring system",
      "keywords": "tpms tire tyre pressure flat horseshoe exclamation amber"
    },
    {
      "id": "eps",
      "name": "Power steering warning",
      "urgency": "check",
      "colour": "amber",
      "looks": "A steering wheel with !",
      "meaning": "A fault in the electric power steering. The steering may feel much heavier.",
      "steps": [
        "Grip the wheel firmly and slow down.",
        "Stop somewhere safe, switch off, wait a little and restart: it may clear.",
        "If it stays on, have it checked."
      ],
      "normal": "Comes on for a few seconds when you switch the ignition on, then goes off.",
      "q": "power steering warning light",
      "keywords": "steering wheel heavy power eps exclamation"
    },
    {
      "id": "low_fuel",
      "name": "Low fuel",
      "urgency": "check",
      "colour": "amber",
      "looks": "A fuel pump",
      "meaning": "Time to fill up soon.",
      "steps": [
        "Fill up with regular unleaded (87 octane or higher)."
      ],
      "q": "low fuel warning light",
      "keywords": "gas fuel pump empty amber"
    },
    {
      "id": "fuel_cap",
      "name": "Fuel cap",
      "urgency": "check",
      "colour": "amber",
      "looks": "A fuel cap symbol, or a message about the fuel cap",
      "meaning": "The fuel cap is loose or missing.",
      "steps": [
        "Stop and tighten the cap until it clicks.",
        "The light can take a few days of driving to go out."
      ],
      "q": "fuel filler cap",
      "keywords": "gas cap fuel cap loose"
    },
    {
      "id": "seat_belt",
      "name": "Seat belt reminder",
      "urgency": "info",
      "colour": "red",
      "looks": "A seated person with a seat belt",
      "meaning": "Someone in the front hasn't buckled up.",
      "steps": [
        "Fasten the belt."
      ],
      "q": "seatbelt warning",
      "keywords": "seatbelt belt person red chime"
    },
    {
      "id": "passenger_airbag",
      "name": "Front passenger airbag ON / OFF",
      "urgency": "info",
      "colour": "amber",
      "word": "ON  OFF",
      "looks": "An airbag symbol with ON or OFF, in the middle of the dash",
      "meaning": "Shows whether the front passenger's airbag is armed. It switches off for a child or an empty seat; that's normal.",
      "steps": [
        "With an adult in the seat it should say ON: have them sit upright, seat back and nothing under the seat.",
        "If it says OFF with an adult sitting properly, have it checked."
      ],
      "q": "front passenger frontal airbag ON and OFF indicators",
      "keywords": "passenger airbag on off weight child"
    },
    {
      "id": "door",
      "name": "Door open",
      "urgency": "info",
      "colour": "red",
      "looks": "A car from above with a door open",
      "meaning": "A door or the tailgate isn't fully shut.",
      "steps": [
        "Close the door or tailgate firmly."
      ],
      "q": "door open warning",
      "keywords": "door tailgate boot open ajar"
    },
    {
      "id": "security",
      "name": "Security indicator",
      "urgency": "info",
      "colour": "red",
      "looks": "A small light that blinks",
      "meaning": "The alarm is set. Blinking with the car locked is normal.",
      "steps": [
        "Nothing to do."
      ],
      "q": "security indicator light",
      "keywords": "alarm security blinking led"
    },
    {
      "id": "turn",
      "name": "Turn signals and hazards",
      "urgency": "info",
      "colour": "green",
      "looks": "Green arrows",
      "meaning": "A turn signal or the hazards are on. Blinking fast means a bulb is out.",
      "steps": [
        "Replace a blown bulb soon."
      ],
      "q": "turn signal indicator",
      "keywords": "arrow blinker indicator hazard green fast"
    },
    {
      "id": "high_beam",
      "name": "High beams",
      "urgency": "info",
      "colour": "blue",
      "looks": "A blue headlamp with straight beams",
      "meaning": "The high beams are on.",
      "steps": [
        "Dip them for oncoming traffic."
      ],
      "q": "high beam indicator",
      "keywords": "brights headlights high beam blue"
    },
    {
      "id": "x_mode",
      "name": "X-MODE",
      "urgency": "info",
      "colour": "green",
      "word": "X-MODE",
      "looks": "The word X-MODE",
      "meaning": "X-MODE is on for slippery or rough ground. Flashing means it's switching off, usually because you've gone over about 25 mph.",
      "steps": [
        "Press the X-MODE button to switch it off on normal roads."
      ],
      "q": "X-MODE",
      "keywords": "x mode xmode snow mud offroad green"
    }
  ],
};

/** Lights matching a few typed words ("red battery", "skid"), most urgent first. Blank: all of them. */
export function findLights(carId, q = "") {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const order = { stop: 0, check: 1, info: 2 };
  return (LIGHTS[carId] || []).filter((l) => {
    const hay = [l.name, l.word, l.looks, l.colour, l.keywords].filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  }).sort((a, b) => order[a.urgency] - order[b.urgency]);
}

// ---------- Roadside ----------
// The old app's steps, made to suit both cars; `extra` adds what differs per car.
const G = (id, title, steps, caution = null) => ({ id, title, steps, caution });
export const ROADSIDE = [
  G("safe", "First: get safe", [
    "Hazard lights on.",
    "If you can, get fully off the road onto level, firm ground, away from traffic.",
    "On a busy road, everyone out on the side away from traffic, and stand well clear of the car.",
    "If anyone is hurt or the car is somewhere dangerous, call 911.",
  ]),
  G("flat", "Flat tyre", [
    "Park on level ground, parking brake on, shift to Park, and chock the wheel diagonally opposite.",
    "Get out the spare, the jack and the wheel-nut wrench.",
    "Loosen the wheel nuts half a turn while the wheel is still on the ground.",
    "Jack at the lift point nearest the flat (the manual shows where) until the tyre is just off the ground.",
    "Take off the nuts and the wheel, fit the spare, and snug the nuts in a star pattern.",
    "Lower the car, then tighten the nuts fully in a star pattern.",
    "Check the spare's pressure, keep under 50 mph on a space-saver, and get the tyre fixed soon.",
  ], "Never put any part of yourself under a car held up only by the jack."),
  G("jump", "Jump start", [
    "Park the cars close but not touching, both engines off.",
    "Red clamp on the flat battery's + terminal.",
    "Other red clamp on the good battery's + terminal.",
    "Black clamp on the good battery's − terminal.",
    "Last black clamp on bare, unpainted metal on the flat car's engine, away from the battery.",
    "Start the good car, wait a few minutes, then start yours.",
    "Take the clamps off in reverse order. Drive for at least 20 minutes, then have the battery tested.",
  ], "Never let the red and black clamps touch."),
  G("hot", "Overheating", [
    "A/C off, heater to full hot and full fan: it pulls heat from the engine.",
    "Pull over safely and switch the engine off.",
    "Wait until the engine has cooled: at least 30 minutes.",
    "With the engine cold, check the coolant reservoir and look for leaks.",
    "If the gauge goes back into the red after a top-up, or coolant is pouring out, call for a tow.",
  ], "Never open the radiator cap on a hot engine."),
];
/** What differs between the cars, by guide. */
export const ROADSIDE_EXTRA = {
  accord: {
    flat: "Spare: T135/80D16 at 60 psi, under the trunk floor. Wheel nuts 80 lbf·ft.",
    jump: "If the factory radio asks for its anti-theft code afterwards, look for the sticker in the glovebox, or ask a Honda dealer.",
    hot: "Coolant: Honda Long-Life Type 2.",
  },
  forester: {
    flat: "Spare: T145/80D17 at 60 psi, under the cargo floor. Wheel nuts 89 lbf·ft.",
    jump: "If a tyre is low or the AWD light comes on after a jump, check the tyres before driving far.",
    hot: "Coolant: Subaru Super Coolant. Watch for the AT OIL TEMP light too on a long climb.",
  },
};

// ---------- The Accord's Maintenance Minder ----------
// The main code (A or B) and sub-items (1–5) the information display shows, e.g. "B13", and the Garage jobs they cover.
const M = (code, title, details, jobs) => ({ code, title, details, jobs });
export const MINDER = [
  M("A", "Replace engine oil", ["Replace engine oil"], ["oil_change"]),
  M("B", "Oil, filter and inspection", ["Replace engine oil and oil filter", "Inspect front and rear brakes", "Check parking brake adjustment",
    "Inspect tie rod ends, steering gearbox and boots", "Inspect suspension and driveshaft boots",
    "Inspect brake hoses and lines, fluid levels, exhaust and fuel lines"], ["oil_change", "oil_filter", "front_brakes", "rear_brakes"]),
  M("1", "Rotate tyres", ["Rotate the tyres", "Check tyre pressure and condition"], ["tire_rotation"]),
  M("2", "Filters and drive belt", ["Replace engine air filter", "Replace cabin (dust and pollen) filter", "Inspect drive belt"],
    ["engine_air_filter", "cabin_filter", "drive_belt"]),
  M("3", "Transmission fluid", ["Replace automatic transmission fluid"], ["atf"]),
  M("4", "Spark plugs and valves", ["Replace spark plugs", "Inspect valve clearance"], ["spark_plugs", "valve_clearance"]),
  M("5", "Engine coolant", ["Replace engine coolant"], ["coolant"]),
];
/** "b 1 3" → the items for B, 1 and 3, in that order. Unknown characters are ignored. */
export function minderItems(code) {
  const seen = new Set();
  return [...String(code || "").toUpperCase().replace(/\s/g, "")].map((ch) => MINDER.find((m) => m.code === ch))
    .filter((m) => m && !seen.has(m.code) && seen.add(m.code));
}
/** The code tidied: main letter first, then sub-items in order ("31b" → "B13"). */
export const minderCode = (code) => minderItems(code).map((m) => m.code).sort((a, b) => (/\d/.test(a) ? 1 : 0) - (/\d/.test(b) ? 1 : 0) || a.localeCompare(b)).join("");
/** The Garage jobs a Minder code covers. */
export const minderJobs = (code) => [...new Set(minderItems(code).flatMap((m) => m.jobs))];

// ---------- How-to guides ----------
// The Accord's are the old Accord app's (Tutorials.kt), written for the 2.4 litre with a five-speed automatic. The
// Forester's are shorter and lean on its manual for figures. `jobIds` tie a guide to the Garage's jobs, so a job's
// sheet can offer it. safety: green (DIY), amber (with care), red (leave it to a garage).
export const SAFETY = { green: "DIY", amber: "With care", red: "Garage job" };
export const GUIDES = {
  accord: [
    {
      "id": "oil_change",
      "title": "Oil and filter change",
      "jobIds": [
        "oil_change",
        "oil_filter"
      ],
      "difficulty": 2,
      "minutes": 45,
      "safety": "green",
      "summary": "Drain the oil, replace the filter and drain-plug washer, refill, and reset the Maintenance Minder. Log every top-up afterwards; this engine is known for oil consumption.",
      "tools": [
        "17 mm wrench or socket",
        "Oil filter wrench",
        "Drain pan",
        "Funnel",
        "Torque wrench",
        "Ramps or jack and stands",
        "Gloves and rags"
      ],
      "parts": [
        "SAE 5W-20 engine oil (confirm in Quick facts)",
        "Oil filter for the 2.4L K24",
        "New drain-plug crush washer"
      ],
      "steps": [
        {
          "caution": "Exhaust parts stay hot long after the engine stops.",
          "title": "Warm up, then cool slightly",
          "body": "Run the engine a few minutes so the oil drains easily, then let it sit so nothing is hot enough to burn you."
        },
        {
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone.",
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under."
        },
        {
          "substeps": [
            "Commonly quoted torque: 29 lbf·ft (39 N·m); confirm in Quick facts"
          ],
          "checks": [
            "New washer fitted",
            "Plug torqued"
          ],
          "title": "Drain",
          "body": "Set the pan under the drain plug, loosen it with the 17 mm wrench, and let the oil drain fully. Fit a new crush washer and reinstall the plug."
        },
        {
          "checks": [
            "Old gasket came off with the filter",
            "New filter hand-tight"
          ],
          "title": "Replace the filter",
          "body": "Unscrew the old filter, wipe the mounting face, and smear fresh oil on the new filter's gasket. Screw it on by hand until the gasket touches, then about three-quarters of a turn more."
        },
        {
          "checks": [
            "No leaks at plug or filter",
            "Level at the upper mark"
          ],
          "manualQuery": "engine oil capacity",
          "title": "Refill and check",
          "body": "Lower the car, fill through the oil cap, start the engine for a minute, check for leaks, shut off, wait a few minutes and check the dipstick. Top up to the upper mark."
        },
        {
          "manualQuery": "Maintenance Minder reset",
          "title": "Reset the Minder",
          "body": "Reset the Maintenance Minder oil life to 100% following the owner's manual, then log the change."
        }
      ]
    },
    {
      "id": "engine_air_filter",
      "title": "Engine air filter",
      "jobIds": [
        "engine_air_filter"
      ],
      "difficulty": 1,
      "minutes": 10,
      "safety": "green",
      "summary": "Swap the paper element in the air box. Minder sub-item 2.",
      "tools": [
        "Screwdriver (if the lid uses screws)",
        "Shop vacuum or rag"
      ],
      "parts": [
        "Engine air filter for the 2.4L"
      ],
      "steps": [
        {
          "title": "Open the air box",
          "body": "Release the clips or screws on the air box lid and lift it enough to reach the filter."
        },
        {
          "checks": [
            "Box clean",
            "New filter seated all round"
          ],
          "title": "Swap the element",
          "body": "Note which way the old filter sits, lift it out, wipe or vacuum loose debris from the box, and set the new filter in the same way."
        },
        {
          "checks": [
            "Lid sealed"
          ],
          "title": "Close up",
          "body": "Refit the lid evenly so the seal isn't pinched, and refasten every clip or screw."
        }
      ]
    },
    {
      "id": "cabin_filter",
      "title": "Cabin air filter",
      "jobIds": [
        "cabin_filter"
      ],
      "difficulty": 1,
      "minutes": 15,
      "safety": "green",
      "summary": "Replace the dust and pollen filter behind the glovebox. Minder sub-item 2.",
      "tools": [
        "Flashlight"
      ],
      "parts": [
        "Cabin air filter for the 2008 Accord"
      ],
      "steps": [
        {
          "manualQuery": "dust and pollen filter",
          "title": "Lower the glovebox",
          "body": "Empty the glovebox, release its stops or damper so it swings down past its normal open position."
        },
        {
          "checks": [
            "Airflow direction noted"
          ],
          "title": "Remove the old filter",
          "body": "Unclip the filter cover and slide the old filter out. Note the airflow arrow."
        },
        {
          "checks": [
            "Arrow matches",
            "Glovebox back on its stops"
          ],
          "title": "Fit the new filter",
          "body": "Slide the new filter in with the arrow the same way, refit the cover and raise the glovebox back into place."
        }
      ]
    },
    {
      "id": "wipers",
      "title": "Wiper blades",
      "jobIds": [
        "wipers"
      ],
      "difficulty": 1,
      "minutes": 10,
      "safety": "green",
      "summary": "Replace both front blades. Record the sizes in Quick facts the first time.",
      "tools": {},
      "parts": [
        "Driver and passenger wiper blades (sizes in Quick facts or the manual)"
      ],
      "steps": [
        {
          "caution": "A bare arm can crack the windshield if it springs back.",
          "title": "Lift the arm",
          "body": "Lift the wiper arm off the glass. Lay a towel on the windshield in case the arm snaps back."
        },
        {
          "manualQuery": "wiper blade",
          "title": "Remove the old blade",
          "body": "Press the release tab and slide the blade down off the hook."
        },
        {
          "checks": [
            "Both blades clicked in",
            "Wipers sweep cleanly"
          ],
          "title": "Fit the new blade",
          "body": "Slide the new blade onto the hook until it clicks, lower the arm, and repeat on the other side."
        }
      ]
    },
    {
      "id": "tire_rotation",
      "title": "Tire rotation",
      "jobIds": [
        "tire_rotation"
      ],
      "difficulty": 2,
      "minutes": 45,
      "safety": "green",
      "summary": "Rotate the tires in the pattern the manual shows and measure tread on each corner. Minder sub-item 1.",
      "tools": [
        "Jack and 2 jack stands",
        "Lug wrench or breaker bar",
        "Torque wrench",
        "Tread depth gauge",
        "Tire pressure gauge"
      ],
      "parts": {},
      "steps": [
        {
          "manualQuery": "tire rotation",
          "title": "Check the pattern",
          "body": "Look up the rotation pattern in the owner's manual before lifting anything."
        },
        {
          "title": "Loosen the lug nuts",
          "body": "With the wheels on the ground, break each lug nut loose a half turn."
        },
        {
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone.",
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under."
        },
        {
          "checks": [
            "Tread measured on all four"
          ],
          "title": "Measure and swap",
          "body": "Measure tread depth on each tire as it comes off and note it, then move each wheel to its new corner."
        },
        {
          "substeps": [
            "Commonly quoted lug torque: 80 lbf·ft (108 N·m); confirm in Quick facts"
          ],
          "checks": [
            "Lugs torqued",
            "Pressures set"
          ],
          "manualQuery": "tire pressure",
          "title": "Torque and set pressure",
          "body": "Snug the nuts in a star pattern, lower the car, then torque in a star pattern. Set pressures to the door-jamb label."
        }
      ]
    },
    {
      "id": "rear_brakes",
      "title": "Rear brake pads: inspect and replace",
      "jobIds": [
        "rear_brakes"
      ],
      "difficulty": 3,
      "minutes": 90,
      "safety": "amber",
      "summary": "This generation is known for early rear pad wear. Measure both pads on each side every inspection; the inner and outer pads can wear unevenly.",
      "tools": [
        "Jack and stands",
        "Lug wrench",
        "Socket set",
        "Caliper piston wind-back tool",
        "Brake cleaner",
        "Pad thickness gauge or ruler",
        "Torque wrench"
      ],
      "parts": [
        "Rear brake pads",
        "Brake hardware kit (clips)",
        "Brake grease for slide pins",
        "Rotors if below minimum or badly scored"
      ],
      "steps": [
        {
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone.",
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under."
        },
        {
          "title": "Remove the wheel",
          "body": "Remove the rear wheel and look at both pads through the caliper, inner and outer."
        },
        {
          "checks": [
            "Inner measured",
            "Outer measured"
          ],
          "title": "Measure",
          "body": "Measure the friction material on the inner and outer pads and log the thinnest. Replace if close to the wear indicator."
        },
        {
          "caution": "Never let the caliper hang on the brake hose.",
          "title": "Remove the caliper",
          "body": "Remove the caliper's lower slide bolt, swing the caliper up or remove it, and take out the pads and clips. Support the caliper; don't hang it by the hose."
        },
        {
          "checks": [
            "Piston fully retracted"
          ],
          "title": "Retract the piston",
          "body": "If the piston won't push straight back, it's the screw-in type used with a built-in parking brake: turn it clockwise with a wind-back tool while pressing."
        },
        {
          "checks": [
            "Slide pins move freely",
            "Caliper bolts tight"
          ],
          "title": "Fit new pads",
          "body": "Clean the bracket, fit the new clips, grease the slide pins lightly, fit the pads and refit the caliper."
        },
        {
          "checks": [
            "Pedal firm",
            "Fluid level OK"
          ],
          "caution": "Don't drive until the pedal is firm.",
          "title": "Before driving",
          "body": "Pump the brake pedal until it's firm, check the fluid level, and bed the pads in with several gentle stops."
        }
      ]
    },
    {
      "id": "front_brakes",
      "title": "Front brake pads: inspect and replace",
      "jobIds": [
        "front_brakes"
      ],
      "difficulty": 3,
      "minutes": 75,
      "safety": "amber",
      "summary": "Inspect and replace the front pads.",
      "tools": [
        "Jack and stands",
        "Lug wrench",
        "Socket set",
        "C-clamp or piston press",
        "Brake cleaner",
        "Torque wrench"
      ],
      "parts": [
        "Front brake pads",
        "Hardware clips",
        "Brake grease for slide pins"
      ],
      "steps": [
        {
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone.",
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under."
        },
        {
          "checks": [
            "Pads measured"
          ],
          "title": "Measure",
          "body": "Remove the wheel, measure inner and outer pads and log the thinnest."
        },
        {
          "caution": "Never let the caliper hang on the brake hose.",
          "title": "Remove the caliper",
          "body": "Remove the slide bolts and lift the caliper off; support it so it doesn't hang on the hose."
        },
        {
          "checks": [
            "Piston back",
            "Reservoir not overflowing"
          ],
          "title": "Press the piston",
          "body": "Press the piston back with a C-clamp and an old pad. Watch the brake fluid reservoir so it doesn't overflow."
        },
        {
          "checks": [
            "Caliper bolts tight"
          ],
          "title": "Fit new pads",
          "body": "Fit the new clips and pads, grease the slide pins lightly and refit the caliper."
        },
        {
          "checks": [
            "Pedal firm"
          ],
          "caution": "Don't drive until the pedal is firm.",
          "title": "Before driving",
          "body": "Pump the pedal until firm and bed the pads in with gentle stops."
        }
      ]
    },
    {
      "id": "battery",
      "title": "Battery test and replacement",
      "jobIds": [
        "battery"
      ],
      "difficulty": 1,
      "minutes": 30,
      "safety": "green",
      "summary": "Check resting voltage with a multimeter, and replace the battery in the right order. Have the radio code ready first.",
      "tools": [
        "Multimeter",
        "10 mm wrench",
        "Terminal brush",
        "Battery hold-down socket"
      ],
      "parts": [
        "Battery (group size in Quick facts)"
      ],
      "steps": [
        {
          "substeps": [
            "About 12.6 V: fully charged",
            "About 12.4 V: partly charged",
            "Below about 12.2 V: low; charge it and retest"
          ],
          "checks": [
            "Voltage logged"
          ],
          "title": "Test",
          "body": "With the car off for a few hours, measure across the terminals."
        },
        {
          "checks": [
            "Radio code to hand"
          ],
          "manualQuery": "anti-theft radio code",
          "title": "Before replacing",
          "body": "Make sure you have the radio's anti-theft code; the factory radio will ask for it."
        },
        {
          "caution": "Negative off first, so a wrench touching the body can't short the battery.",
          "title": "Remove",
          "body": "Disconnect the negative (−) terminal first, then the positive (+). Remove the hold-down and lift the battery out."
        },
        {
          "checks": [
            "Hold-down tight",
            "Terminals tight"
          ],
          "title": "Install",
          "body": "Clean the terminals, set the new battery in, fit the hold-down, then connect positive (+) first and negative (−) last."
        },
        {
          "manualQuery": "clock",
          "title": "After",
          "body": "Enter the radio code and reset the clock."
        }
      ]
    },
    {
      "id": "headlight_bulb",
      "title": "Headlight bulb",
      "jobIds": [
        "bulbs"
      ],
      "difficulty": 2,
      "minutes": 20,
      "safety": "green",
      "summary": "Replace a low or high beam bulb from behind the headlight housing.",
      "tools": [
        "Flashlight",
        "Gloves"
      ],
      "parts": [
        "Bulb (number in Quick facts or the manual)"
      ],
      "steps": [
        {
          "manualQuery": "bulb replacement",
          "title": "Find the bulb number",
          "body": "Check the bulb chart before buying."
        },
        {
          "title": "Reach the bulb",
          "body": "Open the hood and reach behind the headlight housing; on some sides you may need to move a reservoir or duct aside."
        },
        {
          "caution": "Skin oil on halogen glass shortens its life.",
          "title": "Swap",
          "body": "Unplug the connector, twist the bulb counter-clockwise and pull it out. Fit the new bulb without touching its glass, twist to lock, reconnect."
        },
        {
          "checks": [
            "Low beam works",
            "High beam works"
          ],
          "title": "Test",
          "body": "Turn the lights on and check both beams."
        }
      ]
    },
    {
      "id": "spark_plugs",
      "title": "Spark plugs",
      "jobIds": [
        "spark_plugs"
      ],
      "difficulty": 2,
      "minutes": 60,
      "safety": "green",
      "summary": "Replace all four iridium plugs on the K24. Minder sub-item 4, and on the 100,000-mile catch-up list.",
      "tools": [
        "Spark plug socket with extension",
        "10 mm socket",
        "Torque wrench",
        "Compressed air or a brush"
      ],
      "parts": [
        "4 spark plugs (part number in the owner's manual)"
      ],
      "steps": [
        {
          "caution": "Cold engine only.",
          "title": "Engine cold",
          "body": "Work on a cold engine; aluminum threads are easy to damage when hot."
        },
        {
          "checks": [
            "Coil order noted"
          ],
          "title": "Remove the coils",
          "body": "Remove the plastic engine cover if fitted, unplug each coil, remove its 10 mm bolt and pull the coil straight up."
        },
        {
          "title": "Clean and remove",
          "body": "Blow debris out of each well before removing the plug, then unscrew the plug."
        },
        {
          "manualQuery": "spark plug",
          "checks": [
            "Started by hand",
            "Torqued to spec"
          ],
          "title": "Install new plugs",
          "body": "Check the part number and gap against the manual (iridium plugs come pre-gapped; don't bend the electrode). Thread each plug by hand, then torque to spec."
        },
        {
          "checks": [
            "Smooth idle",
            "No warning lights"
          ],
          "title": "Refit coils and test",
          "body": "Refit coils and bolts, reconnect, and start the engine. It should idle smoothly with no check engine light."
        }
      ]
    },
    {
      "id": "valve_clearance",
      "title": "Valve clearance",
      "jobIds": [
        "valve_clearance"
      ],
      "difficulty": 4,
      "minutes": 150,
      "safety": "amber",
      "summary": "Check and adjust valve clearance with feeler gauges on a cold engine. Specs come from Honda's service information, not the owner's manual. A shop job if you're not comfortable turning the engine to TDC.",
      "tools": [
        "Feeler gauges",
        "Valve adjusting tool or screwdriver and wrench",
        "Socket set",
        "Torque wrench"
      ],
      "parts": [
        "Valve cover gasket set"
      ],
      "steps": [
        {
          "caution": "Measured warm, the numbers are meaningless.",
          "title": "Engine cold",
          "body": "Leave the car overnight; clearances are specified cold."
        },
        {
          "title": "Remove the valve cover",
          "body": "Remove the coils and the valve cover bolts, and lift the cover off."
        },
        {
          "title": "Set cylinder 1 to TDC",
          "body": "Turn the crankshaft clockwise by hand until cylinder 1 is at top dead center on its compression stroke, using the timing marks."
        },
        {
          "checks": [
            "Intake checked",
            "Exhaust checked",
            "Locknuts tight"
          ],
          "title": "Measure and adjust",
          "body": "Slide the feeler gauge between rocker and valve; loosen the locknut, adjust until the gauge drags slightly, hold and tighten the locknut. Repeat for each cylinder in firing order."
        },
        {
          "checks": [
            "No leaks",
            "Quiet idle"
          ],
          "title": "Close up",
          "body": "Fit the new gasket, refit the cover and coils, and start the engine. Listen for ticking."
        }
      ]
    },
    {
      "id": "coolant",
      "title": "Coolant drain and fill",
      "jobIds": [
        "coolant"
      ],
      "difficulty": 2,
      "minutes": 60,
      "safety": "amber",
      "summary": "Drain and refill with Honda Long Life Antifreeze/Coolant Type 2, then bleed the air out. Minder sub-item 5.",
      "tools": [
        "Drain pan",
        "Funnel (a spill-free funnel helps)",
        "Pliers"
      ],
      "parts": [
        "Honda Long Life Antifreeze/Coolant Type 2, premixed (capacity in the manual)"
      ],
      "steps": [
        {
          "caution": "Opening a hot radiator cap can spray scalding coolant.",
          "title": "Engine cold",
          "body": "Only open the cooling system cold."
        },
        {
          "checks": [
            "Drain closed"
          ],
          "title": "Drain",
          "body": "Set the pan under the radiator, open the drain plug and remove the radiator cap to let it drain fully. Close the drain."
        },
        {
          "manualQuery": "coolant",
          "title": "Fill",
          "body": "Fill the radiator slowly to the base of the filler neck, and the reservoir to MAX."
        },
        {
          "checks": [
            "No more bubbles",
            "Cap on"
          ],
          "title": "Bleed air",
          "body": "With the cap off and heater on full, run the engine until the fan cycles, topping up as the level drops and bubbles stop. Fit the cap."
        },
        {
          "checks": [
            "Level OK cold"
          ],
          "title": "Recheck",
          "body": "Check the reservoir level after the next cold start and top up if needed."
        }
      ]
    },
    {
      "id": "atf",
      "title": "Automatic transmission fluid",
      "jobIds": [
        "atf"
      ],
      "difficulty": 2,
      "minutes": 45,
      "safety": "green",
      "summary": "Drain and refill with Honda ATF DW-1. One drain-and-fill replaces part of the fluid; many owners repeat it two or three times a few hundred miles apart.",
      "tools": [
        "3/8-inch drive ratchet (for the square drain plug)",
        "Drain pan",
        "Long funnel",
        "Torque wrench"
      ],
      "parts": [
        "Honda ATF DW-1",
        "New drain-plug washer"
      ],
      "steps": [
        {
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone.",
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under."
        },
        {
          "checks": [
            "New washer",
            "Plug tight"
          ],
          "manualQuery": "transmission fluid",
          "title": "Drain",
          "body": "Remove the transmission drain plug and let it drain. Fit a new washer and reinstall the plug."
        },
        {
          "caution": "Use Honda DW-1, not universal ATF.",
          "title": "Refill",
          "body": "Measure what came out and add the same amount of DW-1 through the dipstick tube with a long funnel."
        },
        {
          "checks": [
            "Level within marks"
          ],
          "title": "Check the level",
          "body": "Check on the dipstick the way the manual describes (engine warm, level ground) and adjust."
        }
      ]
    },
    {
      "id": "tpms",
      "title": "TPMS sensors",
      "jobIds": [
        "tpms_sensor"
      ],
      "difficulty": 2,
      "minutes": 30,
      "safety": "amber",
      "summary": "This car has a pressure sensor inside each wheel. The originals are around 18 years old and their sealed batteries run down; a tire shop replaces them with the tire off the rim.",
      "tools": {},
      "parts": [
        "TPMS sensors (one per wheel)",
        "Valve service kits"
      ],
      "steps": [
        {
          "manualQuery": "tire pressure monitoring",
          "title": "Confirm the warning",
          "body": "A TPMS light that stays on with correct pressures, or flashes at start-up, usually points to a sensor fault rather than a leak."
        },
        {
          "title": "Plan with your next tires",
          "body": "Replacing sensors means unmounting tires, so doing it with a tire change saves labor."
        },
        {
          "checks": [
            "Light off after drive"
          ],
          "title": "Have them fitted",
          "body": "A tire shop fits the sensors, rebalances and checks the system with a scan tool."
        }
      ]
    }
  ],
  forester: [
    {
      "id": "oil_change",
      "title": "Oil and filter change",
      "jobIds": [
        "oil_change"
      ],
      "difficulty": 2,
      "minutes": 45,
      "safety": "green",
      "summary": "Drain the oil, change the filter and the drain-plug gasket, and refill with 0W-20 synthetic. On this engine the filter sits on top, so it's an easy one.",
      "tools": [
        "Socket for the drain plug",
        "Oil filter wrench",
        "Drain pan",
        "Funnel",
        "Torque wrench",
        "Ramps or jack and stands",
        "Gloves and rags"
      ],
      "parts": [
        "0W-20 synthetic oil, about 5.1 US qt",
        "Oil filter for the 2.5 litre FB25",
        "New drain-plug gasket"
      ],
      "steps": [
        {
          "title": "Warm up, then cool slightly",
          "body": "Run the engine a few minutes so the oil drains easily, then let it sit so nothing is hot enough to burn you.",
          "caution": "Exhaust parts stay hot long after the engine stops."
        },
        {
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under.",
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone."
        },
        {
          "title": "Drain",
          "body": "Under the engine, find the oil drain plug (not the CVT's, which is further back). Loosen it, let the oil drain fully, fit a new gasket and refit the plug to the torque in the manual.",
          "checks": [
            "Right plug (engine oil, not CVT)",
            "New gasket fitted",
            "Plug torqued"
          ],
          "manualQuery": "engine oil replacing",
          "caution": "Draining the CVT by mistake is an expensive error: if in doubt, check the manual's picture first."
        },
        {
          "title": "Change the filter",
          "body": "Unscrew the old filter from the top of the engine with rags underneath, wipe the mounting face, oil the new filter's gasket and screw it on by hand until it touches, then about three-quarters of a turn more.",
          "checks": [
            "Old gasket came off with the filter",
            "New filter hand-tight"
          ]
        },
        {
          "title": "Refill and check",
          "body": "Fill through the oil cap, start the engine for a minute, check for leaks, switch off, wait a few minutes and check the dipstick. Top up to the upper mark.",
          "checks": [
            "No leaks",
            "Level at the upper mark"
          ],
          "manualQuery": "engine oil capacity"
        }
      ]
    },
    {
      "id": "engine_air_filter",
      "title": "Engine air filter",
      "jobIds": [
        "engine_air_filter"
      ],
      "difficulty": 1,
      "minutes": 10,
      "safety": "green",
      "summary": "Swap the paper element in the air box. No tools needed on most years.",
      "tools": [
        "Rag or shop vacuum"
      ],
      "parts": [
        "Engine air filter for the 2.5 litre FB25"
      ],
      "steps": [
        {
          "title": "Open the air box",
          "body": "Release the clips on the air box lid and lift it enough to reach the filter.",
          "manualQuery": "air cleaner element"
        },
        {
          "title": "Swap the element",
          "body": "Note which way the old filter sits, lift it out, wipe out loose debris, and set the new one in the same way.",
          "checks": [
            "Box clean",
            "New filter seated all round"
          ]
        },
        {
          "title": "Close up",
          "body": "Refit the lid evenly so the seal isn't pinched and refasten every clip.",
          "checks": [
            "Lid sealed"
          ]
        }
      ]
    },
    {
      "id": "cabin_filter",
      "title": "Cabin air filter",
      "jobIds": [
        "cabin_filter"
      ],
      "difficulty": 1,
      "minutes": 15,
      "safety": "green",
      "summary": "Replace the pollen filter behind the glovebox.",
      "tools": [
        "None"
      ],
      "parts": [
        "Cabin air filter for a 2014–2018 Forester"
      ],
      "steps": [
        {
          "title": "Lower the glovebox",
          "body": "Empty the glovebox, then release its stops so it swings down past them.",
          "manualQuery": "air filtration system"
        },
        {
          "title": "Swap the filter",
          "body": "Unclip the filter cover, slide the old filter out, and slide the new one in with the arrow pointing the way the manual shows.",
          "checks": [
            "Arrow the right way"
          ]
        },
        {
          "title": "Close up",
          "body": "Refit the cover and the glovebox stops.",
          "checks": [
            "Glovebox closes properly"
          ]
        }
      ]
    },
    {
      "id": "wipers",
      "title": "Wiper blades",
      "jobIds": [
        "wipers"
      ],
      "difficulty": 1,
      "minutes": 10,
      "safety": "green",
      "summary": "Swap both front blades. Measure the old ones or look up the sizes before buying.",
      "tools": [
        "Towel"
      ],
      "parts": [
        "Two front wiper blades (driver's longer)"
      ],
      "steps": [
        {
          "title": "Lift the arm",
          "body": "Lift the arm off the glass and lay a towel on the windscreen in case it springs back."
        },
        {
          "title": "Swap the blade",
          "body": "Press the release tab, slide the old blade off the hook, and slide the new one on until it clicks.",
          "checks": [
            "Clicked in"
          ]
        },
        {
          "title": "Test",
          "body": "Lower the arm gently and run the wipers with washer fluid.",
          "checks": [
            "Wipes clean, no chatter"
          ],
          "manualQuery": "wiper blades"
        }
      ]
    },
    {
      "id": "tire_rotation",
      "title": "Tyre rotation",
      "jobIds": [
        "tire_rotation"
      ],
      "difficulty": 2,
      "minutes": 45,
      "safety": "green",
      "summary": "Swap front and back on each side, and check pressures and tread. On an AWD car, keeping all four tyres evenly worn matters more than on most.",
      "tools": [
        "Jack and two stands (or four)",
        "Wheel-nut wrench",
        "Torque wrench",
        "Tyre pressure gauge",
        "Tread depth gauge"
      ],
      "parts": [],
      "steps": [
        {
          "title": "Check the pattern",
          "body": "Front to back on the same side, unless the manual says otherwise for your tyres.",
          "manualQuery": "tire rotation"
        },
        {
          "title": "Loosen the nuts",
          "body": "Crack each wheel nut loose while the car is still on the ground."
        },
        {
          "title": "Lift the car safely",
          "body": "Park on flat, solid ground, set the parking brake and chock the wheels that stay down. Lift only at the jack points the manual shows, then set jack stands before going under.",
          "checks": [
            "Parking brake on",
            "Wheels chocked",
            "Jack stands in place"
          ],
          "manualQuery": "jack points",
          "caution": "Never work under the car on the jack alone."
        },
        {
          "title": "Swap and tighten",
          "body": "Move the wheels, snug the nuts in a star pattern, lower the car, then torque them to 89 lbf·ft in a star pattern.",
          "checks": [
            "All nuts torqued"
          ]
        },
        {
          "title": "Pressures and tread",
          "body": "Set the pressures to the door-jamb label (cold) and note the tread depth on each.",
          "checks": [
            "Pressures set"
          ],
          "caution": "If one tyre is much more worn than the others, ask a tyre shop before replacing just one: the AWD needs them matched."
        }
      ]
    }
  ],
};
/** The guide for a job on a car, if there is one. */
export const guideFor = (carId, jobId) => (GUIDES[carId] || []).find((g) => g.jobIds.includes(jobId) || g.id === jobId) || null;
