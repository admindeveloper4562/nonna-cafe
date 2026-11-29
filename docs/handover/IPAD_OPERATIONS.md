# iPad operations

1. In Safari, open Codex Cloud, select the owner-private NONNA-Development environment and start a task on `develop`. Ask it to run the [cloud verification command](CODEX_CLOUD.md) and report the exact SHA.
2. In GitHub **Pull requests**, review the branch diff and green checks before merging to `develop`. In **Actions**, open the engineering run for the merge. Expand **staging-preview** to find the smoke result and URL. The Preview is currently limited to infrastructure health.
3. Use GitHub **Settings → Environments** to verify the branch rules and managed secret names in the [provider setup guide](PROVIDER_SETUP.md). Production requires explicit approval for the qualified candidate.
4. Keep authoritative business facts and the still-private questionnaire in Notion. Use the iPad CMS for operational values as capabilities become available.
5. Perform the [physical iPad checklist](../implementation/IPAD_ACCEPTANCE.md) after app staging is protected. Record device, Safari version, exact candidate, results and approved screenshots with synthetic data.
