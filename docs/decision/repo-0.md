# REPO-0: Remove photo upload

## Problem
Photo upload does not belong in the scope of authentication
## Options
Remove the uploads feature or add upload feature to the scope of auth
## Tradeoffs
Pro - Having the uploads feature, points to another feature that the project has.
Con - Having the uploads feature is not justifiable in a design perspective. It has no relation to authentication in any type of way. It also adds tech debt to a repo that is meant to be extended by other applications

Pro - Delete uploads feature. Less tech debt. Stays consistent with project goal
Con - Deleting an already built feature that uses common aws products. Migrations, Currently there are tables related to photos and deleting the code has to reflect the migration. The photo feature is imbedded deep and wide in the repo.
## Decision and why
Cut because having more features in an applications means more responsibility for maintaining, testing, and extending. This is more true since this auth service is meant to be extended by others. Keeping this repo lean and focus allows other projects to worry less about unneccassry features.

### Migrations
 Enum and PhotoMetadata will  be dropped. After all features are implemented, I'll delete the whole migration history and have fresh migration. This way future projects have a fresh migration tree. 

 Alternative is the squash the old migration now. This in theory could work but its bigger blast radius than just dropping the enum and photometadata table. It also might not be the last time we have to remove tables, so squashing now might just be a redundant work later.

 TODO: Create Ticket Delete all migration history and create a fresh migration.

 
## What would make me change my mind
If the scope of the project extended to common web app features, since profile is a common feature in most app