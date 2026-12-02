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

ferryLine_arrival = Trois Lowkins ont quitté le bac à la tombée du jour. La charrette aussi, avec deux jours de vivres.

ferryCause_arrival = Le bac a heurté le haut-fond. La compagnie a tiré ce qu’elle a pu sur la rive ouest.

ferryLine_fire = Il y a de nouveau un peu de chaleur sur la rive.

ferryCause_fire = La compagnie a ramassé du bois flotté et allumé un feu près de l’épave.

ferryLine_wound = { $helper } a arrêté le saignement de la blessure du naufrage.

ferryCause_wound = { $patient } s’est coupé le bras en quittant l’épave et a reçu un bandage.

ferryLine_packWarning = Des traces de pattes à la lisière du feu.

ferryCause_packWarning = Des loups en chasse rôdent de nuit près de l’épave occupée.

ferryLine_packAttack = La meute est descendue sur la rive.

ferryCause_packAttack = { $wolves ->
        [one] { $wolves } loup a suivi
       *[other] { $wolves } loups ont suivi
    } les traces de chasse jusqu’à la berge occupée.

ferryLine_relief = Les chemins seront tranquilles quelque temps.

ferryCause_relief = { $threat } La compagnie a au moins deux jours pour souffler.

ferryLine_rule = La compagnie veillera sur les siens.

ferryCause_rule = Un compagnon a donné l’ordre de monter la garde.

ferryLine_hamlet = Au hameau, il restait un banc au sec.

ferryCause_hamlet = Un compagnon a rejoint les cabanes en amont de l’épave.

ferryLine_wages = La solde arrive à échéance au bout de trois jours. Une encoche chacun. L’ancien a fait le compte sur le banc.

ferryCause_wages = Le comptoir des soldes tient le compte de ce que la compagnie doit à ses trois rescapés.

ferryLine_toll = Le péager s’est absenté. Les sacs sont toujours là.

ferryCause_toll = Un compagnon a rejoint la porte sur l’autre rive.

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

ferryArrivalTitle = Sur la rive ouest

ferryArrival = Varn : Je suis Varn, et voici Ilse et Odo. Trois Lowkins ont survécu quand le bac s’est brisé sur le haut-fond. On a tiré la charrette de l’eau avec deux jours de vivres. Trouvons un abri, de quoi manger et un passage.

ferryArrivalDismiss = Fermer le récit d’arrivée

ferrySuggestions = Suggestions de départ

ferryValley = Dans la vallée

ferrySkip = Mettre de côté les suggestions de départ

ferryRestore = Afficher les suggestions de départ

ferryDone = Fait

ferryChoicePrompt = Le péage retient des vivres pour le hameau. Les lui livrer ou les prendre pour la charrette ?

fordDiscoveryBond = Un compagnon se souvient de ton aide. Regarde le lien sur son portrait.

fordDiscoveryGrudge = Un compagnon t’en veut. Regarde la rancune sur son portrait.

fordDiscoveryNeed = Ilse : Regarde nos besoins près des portraits. Du sang sur une manche, ça mérite un coup d’œil.

fordDiscoveryChronicle = Odo : Je tiens une chronique. Ouvre-la pour voir ce qui s’est passé et pourquoi.

fordUnread = { $count } à lire

fordUnitIdentity = { $name } · { $faction }

fordFactionCompany = Compagnie

fordFactionVillage = Hameau

fordFactionRaiders = Dents de Poussière

fordFactionWild = Faune

fordUnitVillager = Villageois

fordUnitRaider = Pillard

fordUnitWolf = Loup

fordSite_ferry = Épave du bac

fordSite_ford = Le gué

fordSite_village = Hameau

fordSite_post = Péage

fordSite_camp = Camp des Dents de Poussière

fordSite_ruin = Ruine

ferryGoal_fire = Allumer un feu près de l’épave

ferryWhy_fire = Nos vêtements sont trempés. Donne l’ordre Œuvrer sur la berge près de l’épave.

ferryGoal_wound = Bandager le bras de Varn

ferryWhy_wound = Varn s’est coupé le bras dans le naufrage. Sélectionne un compagnon, puis utilise Œuvrer sur Varn.

ferryGoal_night = Revenir près du feu

ferryWhy_night = L’épave sert de point de ralliement. Allume le feu, quitte la berge, puis reviens.

ferryGoal_rule = Donner l’ordre de monter la garde

ferryWhy_rule = Veillons les uns sur les autres. Donne l’ordre Garder ou adopte la posture de garde.

ferryGoal_hamlet = Rejoindre le hameau

ferryWhy_hamlet = La fumée en amont laisse espérer un abri au sec.

ferryGoal_wages = Se renseigner sur les gages au hameau

ferryWhy_wages = Odo a perdu les comptes dans le naufrage. Utilise Œuvrer près des cabanes pour consulter l’ancien.

ferryGoal_toll = Rejoindre le péage

ferryWhy_toll = La porte sur l’autre rive contrôle les réserves de secours.

ferryGoal_choice = Décider du sort des réserves

ferryWhy_choice = Le hameau attend les vivres du péage. Choisis sur l’un des deux sites.

ferryGoal_food = Demander des vivres au hameau

ferryWhy_food = Il reste au plus une journée de vivres. Utilise Œuvrer près des cabanes pour demander une part du surplus.

ferryGoal_care = Soigner un compagnon blessé

ferryWhy_care = Un compagnon saigne ou a besoin d’une attelle. Utilise Œuvrer sur lui.

ferryGoal_pack = Surveiller les loups près de l’épave

ferryWhy_pack = Une meute en chasse a laissé des traces près de la berge. Restez ensemble ou éloignez-vous de l’épave.

ferryGoal_raid = Surveiller la route des réserves

ferryWhy_raid = Les éclaireurs des Dents de Poussière ont repéré des vivres ici. La chronique explique pourquoi ils visent ce lieu.

ferryGoal_watchToll = Aller voir le péage

ferryWhy_watchToll = La porte abrite des vivres qui peuvent attirer des pillards affamés.

ferryGoal_scoutCamp = Observer le camp des Dents de Poussière

ferryWhy_scoutCamp = Les éclaireurs et les groupes de pillards partent de ces tentes.

ferryGoal_exploreRuin = Explorer la ruine

ferryWhy_exploreRuin = Les traces de la chasse du soir traversent les murs effondrés.

ferryLine_night = La compagnie est de retour près du feu.

ferryCause_night = Elle s’est rassemblée à l’épave après avoir quitté la berge.

ferryLine_camp = La compagnie a trouvé les tentes des Dents de Poussière.

ferryCause_camp = Les pillards de la vallée rapportent leurs provisions ici.

ferryLine_ruin = La compagnie s’est faufilée entre les murs effondrés.

ferryCause_ruin = La chasse du soir amène ici les loups de la vallée.

ferryLine_forage = La charrette a reçu { $food } rations.

ferryCause_forage = La compagnie a demandé des vivres au hameau, qui en avait de reste.

ferryLine_recovery = La compagnie s’est remise sur pied.

ferryCause_recovery = Pendant les dix premiers jours, même une compagnie vaincue survit et se rassemble une fois le danger passé.
