# Simulation narration and its grammatical variants.

combatWon = La compagnie tient le terrain.

combatLost = Les Dents de poussière tiennent le terrain.

combatDraw = Les deux camps se replient.

combatFighter = { $weapon } { $id }

combatResolve = { $target } { $morale } { $cause }.

combatMiss = { $actor } vise { $target } et manque sa cible.

combatBlock = { $target } repousse un coup de { $actor }.

hit = { $actor } frappe { $target } ({ $limb }, { $damage } { $amount }).

glance = { $actor } effleure { $target } ({ $limb }, { $damage } { $amount }).

critical = { $actor } assène un coup violent à { $target } ({ $limb }, { $damage } { $amount }).

hack = Le coup fait couler le sang.

crack = Le gourdin aggrave la contusion.

hook = Le crochet déséquilibre la cible.

aim = Le frondeur entame un long rechargement.

sound = Le membre tient.

bruised = Une contusion apparaît.

broken = Le membre se brise.

destroyed = Le membre est détruit.

combatMorale_steady = se ressaisit

combatMorale_shaken = vacille

combatMorale_breaking = recule

combatMorale_rout = prend la fuite

combatMorale_yield = lâche son arme et se rend

flanked = après un coup reçu dans le dos

outnumbered = face à deux fois plus d’ennemis

allyDown = après la chute d’un allié

leaderDown = après la chute de son chef

allyRouted = après la fuite d’un allié

enemyDown = après avoir mis un ennemi à terre

leaderNearby = à l’appel de son chef tout proche

trapped = faute d’issue

squadHintOrders = Nous avons chacun une part de vivres. Tu peux nous demander de donner la nôtre ou de prendre celle de quelqu’un d’autre.

squadHintDown = { $other } est à terre. Si on tient le terrain, on pourra mettre nos blessés à l’abri.

squadHintBond = Regarde nos portraits. Les anneaux liés montrent à qui on fait confiance. La note te dit pourquoi.

squadHintWarning = On se souvient de tes ordres. Au bout de deux avertissements, on s’en va.

squadRescued = Mis à l’abri

squadLeft = Laissé sur le terrain

squadDown = À terre

squadDeserted = A déserté

squadSays = { $name } · « { $line } »

squadCause = Tour { $tick } · { $cause }

squadFallCause = Tour { $tick } · { $cause } Chute au tour { $fall }.

squadStory_return = J’ai fait demi-tour pour { $other }. On a retrouvé le chemin ensemble.

squadStory_betrayal = J’ai tourné le dos à { $other }, encore à terre.

squadWarning = Je reste cette fois. Donne-moi une raison de plus et je pars.

squadWarningFinal = C’était mon deuxième avertissement.

squadDesertion = Je t’ai prévenu deux fois. Je quitte la compagnie.

squadRefusal_bond = Je reste avec { $other }. Je lui dois bien ça.

squadRefusal_fear = Je ne peux pas retourner chercher { $other }. Je tremble encore.

squadRefusal_distrust = Après ce qui s’est passé, ne me donne plus d’ordres qui concernent { $other }.

squadRefusalCause_bond = L’instinct protecteur et la confiance ont motivé le refus de partir.

squadRefusalCause_fear = Le manque de courage a pris le dessus sur l’envie de revenir.

squadRefusalCause_distrust = L’obéissance, la loyauté et la confiance envers le chef étaient trop faibles.

squadCause_savedMe = { $other } m’a fait quitter le champ de bataille.

squadCause_savedAlly = J’ai sorti { $other } du champ de bataille.

squadCause_abandonedMe = { $other } a suivi l’ordre de me laisser sur place.

squadCause_leftAlly = J’ai suivi l’ordre de laisser { $other } sur place.

squadCause_tookShare = { $other } a pris ma ration.

squadCause_sharedRations = { $other } m’a donné une ration.

squadCause_sawAllyFall = { $otherGender ->
        [feminine] { $other } est tombée pendant le combat.
        [masculine] { $other } est tombé pendant le combat.
       *[other] { $other } a chuté pendant le combat.
    }

squadCause_ralliedMe = { $other } m’a redonné du courage pendant le combat.

squadCauseWitnessedLeave = { $other } a laissé { $subject } sur le terrain.

squadWitnessedLeave = J’ai vu { $other } abandonner { $subject }.

squadMemory_savedMe_plain = J’étais à terre. { $other } m’a porté secours.

squadMemory_savedMe_warm = { $otherGender ->
        [feminine] Je croyais mourir là. Puis { $other } est revenue me chercher.
        [masculine] Je croyais mourir là. Puis { $other } est revenu me chercher.
       *[other] Je croyais mourir là. Puis { $other } a fait demi-tour pour moi.
    }

squadMemory_savedMe_dry = J’ai une dette envers { $other }. Sans aide, je serais encore là-bas.

squadMemory_savedAlly_plain = J’ai mis { $other } à l’abri.

squadMemory_savedAlly_warm = Une fois à l’abri, j’ai entendu { $other } reprendre son souffle.

squadMemory_savedAlly_dry = J’ai encore mal au dos d’avoir porté { $other }. Ça valait le coup.

squadMemory_abandonedMe_plain = J’étais à terre quand { $other } a fait demi-tour.

squadMemory_abandonedMe_warm = J’ai attendu que { $other } revienne.

squadMemory_abandonedMe_dry = Je me souviendrai des pas qui s’éloignaient. Ceux { $otherKey ->
        [ilse] d’{ $other }
        [odo] d’{ $other }
       *[other] de { $other }
    }.

squadMemory_leftAlly_plain = J’ai abandonné { $other }.

squadMemory_leftAlly_warm = J’aurais voulu retourner chercher { $other }.

squadMemory_leftAlly_dry = J’ai suivi l’ordre. { $other } en a payé le prix.

squadMemory_tookShare_plain = { $other } a pris la nourriture qui m’était destinée.

squadMemory_tookShare_warm = J’avais faim. { $other } le savait et a quand même pris ma part.

squadMemory_tookShare_dry = { $other } a mangé. Moi, j’ai compté les miettes.

squadMemory_sharedRations_plain = { $other } m’a donné une part de vivres.

squadMemory_sharedRations_warm = { $other } a vu que j’avais faim et m’a mis une ration dans les mains.

squadMemory_sharedRations_dry = { $other } a sauté un repas pour moi. Ça aussi, je le compte.

squadMemory_sawAllyFall_plain = J’ai vu { $other } s’écrouler.

squadMemory_sawAllyFall_warm = J’ai appelé { $other } après sa chute. Aucune réponse.

squadMemory_sawAllyFall_dry = Un instant, { $other } était debout. L’instant d’après, à terre.

squadMemory_ralliedMe_plain = { $other } a appelé. J’ai repris ma place dans le rang.

squadMemory_ralliedMe_warm = J’ai entendu { $other } et j’ai repris pied.

squadMemory_ralliedMe_dry = { $other } a crié. Mes jambes ont enfin retrouvé leur utilité.

combatDown_headBlow = { $target } perd connaissance sous un coup à la tête.

combatDown_bloodLoss = { $target } s’effondre après avoir perdu trop de sang.

combatDown_torsoTrauma = { $target } s’effondre après une blessure au torse.

failureCaptureHint = Les pillards ont emmené { $other } dans leur camp. On va à sa recherche ?

failureEscape = S’évader avec { $name }

failureCaptured = Captivité au camp des pillards

failureCaptiveLeft = Abandon en captivité

failureEscaped = Évasion

failureRecovered = Soins reçus au feu de camp

failureDead = Décès faute de soins

failureLostHand = Main perdue

failureWoodenHook = Crochet en bois

squadCause_setOutToRescue = Départ vers le camp des pillards pour libérer { $other }.

squadMemory_setOutToRescue_plain = Je suis allé au camp chercher { $other }.

squadMemory_setOutToRescue_warm = Je devais essayer de ramener { $other }.

squadMemory_setOutToRescue_dry = Les pillards détenaient { $other }. Je les ai suivis.

failureRescueCause = { $other } et moi avons survécu à l’attaque du camp.

failureLeaveCause = { $otherGender ->
        [feminine] Sur ordre, { $other } est restée au camp des pillards.
        [masculine] Sur ordre, { $other } est resté au camp des pillards.
       *[other] Il a fallu laisser { $other } au camp des pillards.
    }

failureLeaveStory = J’ai laissé { $other } aux mains des pillards.

fordQueued = { $count ->
        [one] { $count } ordre en attente. Une ligne pâle montre le chemin.
       *[other] { $count } ordres en attente. Les lignes pâles montrent le chemin.
    }

ferryRations = Jour { $day } · Rations dans la charrette : { $food }

ferryReputation = Réputation dans la vallée : { $standing }

ferryRaidEnded = Les Dents de Poussière se sont retirées.

ferryPackEnded = Les loups se sont dispersés.

ferryGuide_fire = Odo : Un feu, d’abord. J’ai eu ma dose d’eau.

ferryGuide_wound = Ilse : Donne-moi ton bras, Varn. Celui dont la manche est sèche, s’il t’en reste une.

ferryGuide_night = Odo : Restons près du feu. La nuit a déjà assez de compagnie.

ferryGuide_rule = Ilse : Prenons l’habitude de veiller les uns sur les autres.

ferryGuide_hamlet = Varn : Il y a de la fumée en amont. Avec un peu de chance, quelqu’un aura une chaise sèche.

ferryGuide_wages = Odo : Voyons ce qu’on doit. La rivière a pris ma bourse et m’a laissé les comptes.

ferryGuide_toll = Varn : Passons par le gué. L’ancien dit que le péager surveille l’autre rive.

ferryGuide_choice = Ilse : On peut porter les vivres au hameau ou les garder. Dans les deux cas, quelqu’un s’en souviendra.

ferryLine_arrival = Trois Lowkins ont quitté le bac à la tombée du jour. La charrette aussi, avec deux jours de vivres.

ferryCause_arrival = Le bac a heurté le haut-fond. La compagnie a tiré ce qu’elle a pu sur la rive ouest.

ferryLine_fire = Il y a de nouveau un peu de chaleur sur la rive.

ferryCause_fire = La compagnie a ramassé du bois flotté et allumé un feu près de l’épave.

ferryLine_wound = { $helper } a noué le bandage de { $patient }. Il a demandé si ça tiendrait aussi sa manche.

ferryCause_wound = { $patient } s’est entaillé le bras en quittant l’épave. { $helper } a arrêté le saignement.

ferryLine_packWarning = Des traces de pattes à la lisière du feu.

ferryCause_packWarning = Des loups en chasse ont flairé le sang de la blessure du naufrage.

ferryLine_packAttack = La meute est descendue sur la rive.

ferryCause_packAttack = { $wolves ->
        [one] { $wolves } loup a suivi
       *[other] { $wolves } loups ont suivi
    } l’odeur jusqu’au feu de la compagnie.

ferryLine_relief = Les chemins seront tranquilles quelque temps.

ferryCause_relief = { $threat } La compagnie a au moins deux jours pour souffler.

ferryLine_dawn = L’aube a retrouvé la compagnie sur la rive. Odo dit que même les bottes trempées ont meilleure mine au soleil.

ferryCause_dawn = La première chasse est terminée et il fait assez clair pour reprendre la route.

ferryLine_rule = La compagnie veillera sur les siens.

ferryCause_rule = Après les loups, la compagnie a adopté sa première consigne : se protéger les uns les autres.

ferryLine_hamlet = Le hameau avait un banc de libre. { $patient } avait presque oublié le toucher du bois sec.

ferryCause_hamlet = La compagnie a remonté la rivière en suivant la fumée et a trouvé un abri.

ferryLine_wages = La solde arrive à échéance au bout de trois jours. Une encoche chacun. L’ancien a fait le compte sur le banc.

ferryCause_wages = Le comptoir des soldes tient le compte de ce que la compagnie doit à ses trois rescapés.

ferryLine_toll = Le péager s’est absenté. Les sacs sont toujours là.

ferryCause_toll = La compagnie a atteint le poste où, selon l’ancien, les vivres étaient retenus.

ferryLine_help = Le village se souviendra du parti qu’a pris la compagnie.

ferryCause_help = Le village a reçu { $food ->
        [one] { $food } ration
       *[other] { $food } rations
    } au péage. La nouvelle reste dans la vallée.

ferryLine_rob = Le péager se souviendra de ceux qui ont fouillé les réserves.

ferryCause_rob = La compagnie a pris { $food ->
        [one] { $food } ration
       *[other] { $food } rations
    } au péage. La nouvelle reste dans la vallée.

ferryLine_raidWarning = On a vu les éclaireurs des Dents de Poussière. Le raid pourrait partir dans { $hours ->
        [one] { $hours } heure
       *[other] { $hours } heures
    }.

ferryCause_raidWarning = Les éclaireurs ont repéré { $stock ->
        [one] { $stock } ration
       *[other] { $stock } rations
    } { ferrySiteAt }, à { $distance } cases. Faim : { $hunger } %.

ferryLine_raidAttack = Les Dents de Poussière se dirigent { ferrySiteTo }.

ferryCause_raidAttack = Faim : { $hunger } %. Les pillards voyaient encore { $stock ->
        [one] { $stock } ration
       *[other] { $stock } rations
    } à { $distance } cases sur la carte.

ferryLine_raidWithdrawn = Les Dents de Poussière ont laissé passer l’heure.

ferryCause_raidWithdrawn = Les éclaireurs n’avaient plus la même cible digne d’un raid.

ferryLine_rations = La compagnie a compté les vivres du jour.

ferryCause_rations = La compagnie a mangé { $eaten ->
        [one] { $eaten } ration
       *[other] { $eaten } rations
    } sur les { $needed } qu’il lui fallait.

squadCause_dressedWreckWound = { $other } a arrêté le saignement après le naufrage du bac.

squadMemory_dressedWreckWound_plain = Je dois la vie à { $other }. Elle dit que le bandage suffira pour l’instant.

squadMemory_dressedWreckWound_warm = Grâce à { $other }, j’ai encore un peu de temps dans ce monde. Ça me suffit.

squadMemory_dressedWreckWound_dry = { $other } m’a sauvé la vie. J’ai proposé de rendre la manche. Personne n’en a voulu.

ferryGuide_pack = Ilse : Restons ensemble. Le feu est derrière nous.

ferryGuide_raid = Varn : Surveillez la route des réserves. Leurs éclaireurs savaient où chercher.

ferryLine_elderWarning = L’ancien a baissé la voix. Selon lui, le péager a l’oreille fine quand il s’agit de sacs de grain.

ferryCause_elderWarning = Les vivres du village étaient encore retenus au péage du pont.

ferryLine_raidLoot = Les Dents de Poussière sont rentrées au camp avec { $food ->
        [one] { $food } ration
       *[other] { $food } rations
    }.

ferryCause_raidLoot = Les pillards ont pris ce qu’ils ont pu { ferrySiteAt }.

ferryLine_raidDefended = Les Dents de Poussière sont rentrées les mains vides.

ferryCause_raidDefended = La compagnie a chassé les pillards avant qu’ils ne prennent les vivres { ferrySiteFrom }.

ferrySiteAt = { $site ->
        [village] au hameau
       *[toll] au poste de péage
    }

ferrySiteTo = { $site ->
        [village] vers le hameau
       *[toll] vers le poste de péage
    }

ferrySiteFrom = { $site ->
        [village] du hameau
       *[toll] du poste de péage
    }
