# Simulation narration and its grammatical variants.

combatWon = The company holds the field.

combatLost = The Dust Teeth hold the field.

combatDraw = Both sides break away.

combatFighter = { $weapon } { $id }

combatResolve = { $target } { $morale } { $cause }.

combatMiss = { $actor } attacks { $target } and misses.

combatBlock = { $target } turns aside a blow from { $actor }.

hit = { $actor } strikes { $target } ({ $limb }, { $damage } { $amount }).

glance = { $actor } grazes { $target } ({ $limb }, { $damage } { $amount }).

critical = { $actor } lands a heavy blow on { $target } ({ $limb }, { $damage } { $amount }).

hack = The hack draws blood.

crack = The cudgel deepens the bruise.

hook = The hook knocks the target off balance.

aim = The slinger starts a long reload.

sound = The limb holds.

bruised = A bruise forms.

broken = The limb breaks.

destroyed = The limb is destroyed.

combatMorale_steady = steadies themselves

combatMorale_shaken = wavers

combatMorale_breaking = falls back

combatMorale_rout = flees

combatMorale_yield = drops their weapon and yields

flanked = after a blow from behind

outnumbered = when outnumbered two to one

allyDown = after an ally falls

leaderDown = after their leader falls

allyRouted = after an ally flees

enemyDown = after felling an enemy

leaderNearby = at the call of their nearby leader

trapped = with no way out

squadHintOrders = We each have a share of rations. You can ask us to give ours away or take someone else’s.

squadHintDown = { $other } is down. If we hold the field, we can carry our wounded to safety.

squadHintBond = Look at our portraits. The linked rings show who we trust, and the note tells you why.

squadHintWarning = We remember what you ask of us. After two warnings, we walk.

squadRescued = Carried to safety

squadLeft = Left on the field

squadDown = Down

squadDeserted = Deserted

squadSays = { $name } · “{ $line }”

squadCause = Turn { $tick } · { $cause }

squadFallCause = Turn { $tick } · { $cause } Fall at turn { $fall }.

squadStory_return = I went back for { $other }. We made it out together.

squadStory_betrayal = I walked away while { $other } was still on the ground.

squadWarning = I’ll stay this time. Give me one more reason and I’m gone.

squadWarningFinal = That was my second warning.

squadDesertion = I warned you twice. I’m leaving the company.

squadRefusal_bond = I’m staying with { $other }. I owe that much.

squadRefusal_fear = I can’t go back for { $other }. I’m still shaking.

squadRefusal_distrust = After what happened, I won’t take another order about { $other }.

squadRefusalCause_bond = Protectiveness and trust made the squad member refuse to leave.

squadRefusalCause_fear = Low courage outweighed the urge to go back.

squadRefusalCause_distrust = Obedience, loyalty and trust in the leader were too low.

squadCause_savedMe = { $other } carried me off the field.

squadCause_savedAlly = I carried { $other } off the field.

squadCause_abandonedMe = { $other } followed the order to leave me behind.

squadCause_leftAlly = I followed the order to leave { $other } behind.

squadCause_tookShare = { $other } took my ration.

squadCause_sharedRations = { $other } gave me a ration.

squadCause_sawAllyFall = { $other } went down during the fight.

squadCause_ralliedMe = { $other } rallied me during the fight.

squadCauseWitnessedLeave = { $other } left { $subject } on the field.

squadWitnessedLeave = I watched { $other } walk away from { $subject }.

squadMemory_savedMe_plain = I was down. { $other } carried me out.

squadMemory_savedMe_warm = I thought I’d die there. Then { $other } came back for me.

squadMemory_savedMe_dry = I owe { $other } for getting me off that ground.

squadMemory_savedAlly_plain = I carried { $other } back to safety.

squadMemory_savedAlly_warm = I felt { $other } breathe again when I set them down.

squadMemory_savedAlly_dry = My back still hurts from carrying { $other }. Worth it.

squadMemory_abandonedMe_plain = { $other } left me on the ground.

squadMemory_abandonedMe_warm = I kept waiting for { $other } to come back.

squadMemory_abandonedMe_dry = I’ll remember whose footsteps I heard walking away. { $other }.

squadMemory_leftAlly_plain = I walked away from { $other }.

squadMemory_leftAlly_warm = I wish I had gone back for { $other }.

squadMemory_leftAlly_dry = I followed the order. { $other } paid for it.

squadMemory_tookShare_plain = { $other } took the food meant for me.

squadMemory_tookShare_warm = I was hungry. { $other } knew, and took my share anyway.

squadMemory_tookShare_dry = { $other } ate. I counted crumbs.

squadMemory_sharedRations_plain = { $other } gave me a share of food.

squadMemory_sharedRations_warm = { $other } saw I was hungry and pressed a ration into my hands.

squadMemory_sharedRations_dry = { $other } gave up a meal for me. I keep count of that, too.

squadMemory_sawAllyFall_plain = I saw { $other } hit the ground.

squadMemory_sawAllyFall_warm = I called to { $other } when they fell. No answer.

squadMemory_sawAllyFall_dry = One moment { $other } was standing. The next, the ground took them.

squadMemory_ralliedMe_plain = { $other } called me back into line.

squadMemory_ralliedMe_warm = I heard { $other } and found my feet again.

squadMemory_ralliedMe_dry = { $other } called out. My legs finally remembered their job.

combatDown_headBlow = { $target } is knocked out by a blow to the head.

combatDown_bloodLoss = { $target } collapses from blood loss.

combatDown_torsoTrauma = { $target } collapses from a chest injury.

failureCaptureHint = They took { $other } to their camp. Do we go after them?

failureEscape = Escape with { $name }

failureCaptured = Held at the raider camp

failureCaptiveLeft = Left in captivity

failureEscaped = Escaped

failureRecovered = Treated at the campfire

failureDead = Died of untreated wounds

failureLostHand = Lost a hand

failureWoodenHook = Wooden hook

squadCause_setOutToRescue = Set out for the raider camp to rescue { $other }.

squadMemory_setOutToRescue_plain = I went to the camp for { $other }.

squadMemory_setOutToRescue_warm = I had to try to bring { $other } home.

squadMemory_setOutToRescue_dry = The raiders had { $other }. I went after them.

failureRescueCause = { $other } and I survived the raid on the camp.

failureLeaveCause = The order left { $other } at the raider camp.

failureLeaveStory = I left { $other } in the raiders’ hands.

fordQueued = { $count ->
        [one] Orders waiting: { $count }. A pale line shows the way.
       *[other] Orders waiting: { $count }. Pale lines show the way.
    }

ferryRations = Day { $day } · Cart rations: { $food }

ferryReputation = Valley standing: { $standing }

ferryRaidEnded = The Dust Teeth have pulled back.

ferryPackEnded = The wolves have scattered.

ferryLine_arrival = Three Lowkin made it off the ferry at dusk. The cart did too, with two days of food.

ferryCause_arrival = The ferry struck the shoal. The company dragged what it could onto the west bank.

ferryLine_fire = There’s a little warmth on the bank again.

ferryCause_fire = The company gathered driftwood and lit a fire beside the wreck.

ferryLine_wound = { $helper } stopped the bleeding from the ferry wound.

ferryCause_wound = { $patient } cut his arm escaping the wreck and got a fresh bandage.

ferryLine_packWarning = Pawprints at the edge of the firelight.

ferryCause_packWarning = Wolves on the night hunt are ranging near the occupied wreck.

ferryLine_packAttack = The pack has come down to the bank.

ferryCause_packAttack = { $wolves ->
        [one] { $wolves } wolf followed
       *[other] { $wolves } wolves followed
    } the hunting trail to the occupied bank.

ferryLine_relief = The roads are quiet for a while.

ferryCause_relief = { $threat } The company has at least two days to catch its breath.

ferryLine_rule = The company will guard its own.

ferryCause_rule = Someone gave the guard order to watch over the company.

ferryLine_hamlet = The hamlet had a dry bench to spare.

ferryCause_hamlet = A companion reached the huts upstream from the wreck.

ferryLine_wages = Wages fall due after three days. One tally apiece. The elder counted it out on the bench.

ferryCause_wages = The wage counter keeps a tally of what the company owes its three survivors.

ferryLine_toll = The toll keeper has stepped away. The sacks are still here.

ferryCause_toll = A companion reached the gate on the far bank.

ferryLine_help = The village will remember whose side the company took.

ferryCause_help = The village received { $food ->
        [one] { $food } ration
       *[other] { $food } rations
    } from the toll. Word stays in the valley.

ferryLine_rob = The toll keeper will remember who went through the stores.

ferryCause_rob = The company took { $food ->
        [one] { $food } ration
       *[other] { $food } rations
    } from the toll. Word stays in the valley.

ferryLine_raidWarning = Dust Teeth scouts have been seen. The raid may set out in { $hours ->
        [one] { $hours } hour
       *[other] { $hours } hours
    }.

ferryCause_raidWarning = The scouts saw { $stock ->
        [one] { $stock } ration
       *[other] { $stock } rations
    } { ferrySiteAt }, { $distance } map cells away. Hunger: { $hunger }%.

ferryLine_raidAttack = The Dust Teeth are making { ferrySiteTo }.

ferryCause_raidAttack = Hunger: { $hunger }%. The raiders could still see { $stock ->
        [one] { $stock } ration
       *[other] { $stock } rations
    } from { $distance } map cells away.

ferryLine_raidWithdrawn = The Dust Teeth let the hour pass.

ferryCause_raidWithdrawn = The scouts no longer had the same target worth raiding.

ferryLine_rations = The company counted out the day’s food.

ferryCause_rations = The company ate { $eaten ->
        [one] { $eaten } ration
       *[other] { $eaten } rations
    } out of the { $needed } it needed.

squadCause_dressedWreckWound = { $other } stopped the bleeding after the ferry wreck.

squadMemory_dressedWreckWound_plain = I owe { $other } my life. She says the bandage will do for now.

squadMemory_dressedWreckWound_warm = { $other } kept me in this world a little longer. I’m glad of it.

squadMemory_dressedWreckWound_dry = { $other } saved my life. I offered the sleeve back. No takers.

ferryLine_raidLoot = The Dust Teeth returned to camp with { $food ->
        [one] { $food } ration
       *[other] { $food } rations
    }.

ferryCause_raidLoot = The raiders took what they could { ferrySiteAt }.

ferryLine_raidDefended = The Dust Teeth went home with empty hands.

ferryCause_raidDefended = The company drove the raiders away before they could take food { ferrySiteFrom }.

ferrySiteAt = { $site ->
        [village] at the hamlet
       *[toll] at the toll post
    }

ferrySiteTo = { $site ->
        [village] for the hamlet
       *[toll] for the toll post
    }

ferrySiteFrom = { $site ->
        [village] from the hamlet
       *[toll] from the toll post
    }

ferryArrivalTitle = On the west bank

ferryArrival = Varn: I’m Varn, and these are Ilse and Odo. Three Lowkin left after the ferry broke on the shoal. We hauled the cart out with two days of food. Let’s find shelter, more to eat, and a way across.

ferryArrivalDismiss = Close arrival card

ferrySuggestions = Opening suggestions

ferryValley = Around the valley

ferrySkip = Set opening suggestions aside

ferryRestore = Show opening suggestions

ferryDone = Done

ferryChoicePrompt = The toll holds supplies for the hamlet. Send them on or take them for the cart?

fordDiscoveryBond = A companion remembers your help. Look for the bond on their portrait.

fordDiscoveryGrudge = A companion holds a grudge. Look for it on their portrait.

fordDiscoveryNeed = Ilse: Check our needs by the portraits. Blood on a sleeve is worth a closer look.

fordDiscoveryChronicle = Odo: I’m keeping a chronicle. Open it to see what happened and why.

fordUnread = { $count } unread

fordUnitIdentity = { $name } · { $faction }

fordFactionCompany = Company

fordFactionVillage = Hamlet

fordFactionRaiders = Dust Teeth

fordFactionWild = Wildlife

fordUnitVillager = Villager

fordUnitRaider = Raider

fordUnitWolf = Wolf

fordSite_ferry = Ferry wreck

fordSite_ford = The ford

fordSite_village = Hamlet

fordSite_post = Toll post

fordSite_camp = Dust Teeth camp

fordSite_ruin = Ruin

ferryGoal_fire = Light a fire by the wreck

ferryWhy_fire = Our clothes are soaked. Use Work on the bank by the wreck.

ferryGoal_wound = Bandage Varn’s arm

ferryWhy_wound = Varn cut his arm in the wreck. Select a companion, then use Work on Varn.

ferryGoal_night = Come back to the fire

ferryWhy_night = The wreck is a place to regroup. Light the fire, leave the bank and return.

ferryGoal_rule = Order the company to guard

ferryWhy_rule = We can watch each other’s backs. Use the Guard order or set the Guard stance.

ferryGoal_hamlet = Walk to the hamlet

ferryWhy_hamlet = Smoke upstream suggests someone has dry shelter.

ferryGoal_wages = Ask about wages at the hamlet

ferryWhy_wages = Odo lost the tally in the wreck. Use Work near the huts to ask the elder.

ferryGoal_toll = Walk to the toll post

ferryWhy_toll = The gate on the far bank controls the relief stores.

ferryGoal_choice = Decide what to do with the stores

ferryWhy_choice = The hamlet is waiting on the toll’s food. Decide at either site.

ferryGoal_food = Ask for food at the hamlet

ferryWhy_food = The cart has at most one day of food left. Use Work near the huts to ask for a surplus share.

ferryGoal_care = Treat a wounded companion

ferryWhy_care = A companion is bleeding or needs a splint. Use Work on them.

ferryGoal_pack = Watch for wolves by the wreck

ferryWhy_pack = A hunting pack has left tracks near the bank. Stay together or leave the wreck.

ferryGoal_raid = Watch the road to the stores

ferryWhy_raid = Dust Teeth scouts spotted food here. The chronicle records why they chose this site.

ferryGoal_watchToll = Look in on the toll post

ferryWhy_watchToll = The gate holds food that can draw hungry raiders.

ferryGoal_scoutCamp = Scout the Dust Teeth camp

ferryWhy_scoutCamp = Scouts and raiding parties set out from these tents.

ferryGoal_exploreRuin = Look around the ruin

ferryWhy_exploreRuin = Wolf tracks lead through the broken walls on the evening hunt.

ferryLine_night = The company is back by the fire.

ferryCause_night = They regrouped at the wreck after leaving the bank.

ferryLine_camp = The company found the Dust Teeth’s tents.

ferryCause_camp = This is where the valley’s raiders return with their supplies.

ferryLine_ruin = The company picked its way among broken walls.

ferryCause_ruin = The evening hunt brings the valley’s wolves here.

ferryLine_forage = The cart took on { $food } rations.

ferryCause_forage = The company asked at the hamlet and there was food to spare.

ferryLine_recovery = The company got back on its feet.

ferryCause_recovery = During the first ten days, even a defeated company survives to regroup when the danger passes.
