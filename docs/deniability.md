# Can someone tell that a second space exists?

Shadowbox has an optional safety passphrase. It opens a second, separate space, for when
someone forces her to unlock the app. That only protects her if the second space cannot be
noticed. This is the promise:

> Someone with one passphrase and a full copy of the browser's storage cannot tell whether
> a second space exists.

**Status:** the leaks in the table below are closed in the code, and
`test/deniability.test.ts` checks them. It has not been tested on a real phone yet.

## Threat model

**Who we protect against.** Someone close to her, such as a partner or a family member, or
someone they ask for help. We assume that this person:

- has her unlocked phone or computer in their hands
- knows that Sprout is Shadowbox, and has read its public code
- has been given one passphrase, and can look at every screen it opens
- can copy everything the browser stores for the app, and any backup file
- can measure how long unlocking takes

**What they must not learn.** Whether another passphrase opens something else.

## Before: what gives it away

Measured on commit `accc64e` with fake-indexeddb in Node 22, at 600,000 PBKDF2 rounds.
Times are the median of 7 runs on one laptop. Only the difference between them matters.

| # | Leak | Evidence |
| --- | --- | --- |
| 1 | A second key exists | `prefs` holds `soil` with one space, and `soil` and `soil2` with two |
| 2 | Every row names its space | `seeds[].space` is stored as plain text (`soil` or `soil2`) |
| 3 | Other settings name it too | `leaf2`, `roots2`, `petals2` and `guided2` appear once the safety space is used |
| 4 | Number and size of rows | The safety space shows 0 items while storage holds 9 rows, whose sizes follow the length of the evidence |
| 5 | Unlock time | A wrong passphrase takes 137 ms with one space and 272 ms with two. With two spaces, the safety passphrase takes 270 ms and the main one 135 ms |
| 6 | The Settings screen | The Safety passphrase and Backup sections are missing in the safety space |
| 7 | "Delete everything" | Used in the safety space, it leaves all 9 rows of the main space in storage |
| 8 | Backup file | It contains `soil2` and the `space` tags, and its size grows with the evidence |

## Limits

These stay true even though the leaks above are closed:

- The app's code is public. Someone who knows Sprout knows that a second space is
  *possible*. The aim is that they cannot prove that one is *used*.
- Someone who copies the storage twice, at different times, can see which parts changed.
  A backup file is such a copy too, so an old backup can be compared with the phone.
- Browsers may keep old, deleted data on disk for a while.
- It does not help against spyware, a recorded screen, or PDF reports left in Downloads.
- It cannot stop someone from demanding a second passphrase. A person who has none cannot
  prove that either.
