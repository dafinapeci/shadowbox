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

## After

Measured the same way on the finished version, with 9 items in each used case.

| # | Leak | Now |
| --- | --- | --- |
| 1 | A second key exists | Both regions always have a header. An unused one is random bytes |
| 2 | Every row names its space | Rows are numbered pieces of a region. Nothing says what they hold |
| 3 | Other settings name it too | They are inside the encrypted region. Outside it, only the code word, the plants and display settings are stored |
| 4 | Number and size of rows | 770 records, 50,333,784 bytes: fresh, one space, two spaces, or after "Delete everything" |
| 5 | Unlock time | Both headers are always tried. A wrong passphrase takes 84 ms with one space and with two. With two spaces, the main one takes 82 ms and the safety one 85 ms |
| 6 | The Settings screen | The same sections in both spaces. The safety passphrase can only be chosen during setup |
| 7 | "Delete everything" | Refills the open space with random bytes. The other space is not touched, and the storage still looks the same |
| 8 | Backup file | Always 50,333,853 bytes, with both regions in it |

Found on the way and also closed: Chrome offered to save the passphrases, and the welcome
guide showed that the safety space had never been opened. The save offer was only tested in
Chrome, not in Firefox or Safari.

In desktop Chrome with the processor slowed down 6 times, the first launch needed about 2.3
seconds to fill the regions, in the background, and setup about 2.2 seconds.

## Limits

These stay true even though the leaks above are closed:

- The app's code is public. Someone who knows Sprout knows that a second space is
  *possible*. The aim is that they cannot prove that one is *used*.
- Someone who copies the storage twice, at different times, can see which parts changed.
  A backup file is such a copy too, so an old backup can be compared with the phone.
- An empty space can look suspicious. It helps to open it once and add something harmless.
- Browsers may keep old, deleted data on disk for a while.
- It does not help against spyware, a recorded screen, or PDF reports left in Downloads.
- It cannot stop someone from demanding a second passphrase. A person who has none cannot
  prove that either.
