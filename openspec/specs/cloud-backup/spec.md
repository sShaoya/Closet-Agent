# cloud-backup Specification

## Purpose

Keep a second copy of the closet data on the user's Mac, made every day, so the outfits, clothes, tags and outfit photos
can come back after a mistake or after Supabase loses them.

## Requirements

### Requirement: Copy the cloud data to the Mac

The backup command SHALL save every row of `items`, `outfits` and `outfit_items` in one new file, and every saved
outfit photo and collage in a folder on the Mac. It MUST NOT change anything in the cloud or call Claude.

#### Scenario: First backup

- **WHEN** the user runs the backup and the folder is empty
- **THEN** the folder has one data file with all rows, and all outfit photos and collages
- **AND** the command prints how many outfits, clothes and photos the copy holds

#### Scenario: Only new photos are downloaded

- **WHEN** the user runs the backup again after saving one more outfit
- **THEN** only the new outfit's photo and collage are downloaded

### Requirement: Older copies stay for 90 days

The backup command MUST NOT change an older data file, or change or delete a photo in the folder. It SHALL delete data
files older than 90 days, but only after a complete backup, and it MUST keep the newest of them.

#### Scenario: An outfit was deleted in the cloud

- **WHEN** an outfit is deleted in the cloud and the user runs the backup again
- **THEN** the older data file still has the outfit, and its photo is still in the folder

#### Scenario: A data file is older than 90 days

- **WHEN** a backup is complete and the folder has two data files made more than 90 days ago
- **THEN** the older one is deleted, and the newer one, all photos and all other data files stay

#### Scenario: No backup ran for more than 90 days

- **WHEN** the only older data file was made more than 90 days ago and a backup is complete
- **THEN** that data file stays, because it can be the only copy from before a mistake

#### Scenario: Old data files and an incomplete backup

- **WHEN** a backup is not complete
- **THEN** no data file is deleted

### Requirement: An incomplete backup says so

The backup command SHALL say that the backup is not complete, name each missing photo and exit with an error, when it
can't download a photo or when a saved outfit's photo is not in the cloud.

#### Scenario: One download fails

- **WHEN** one photo can't be downloaded
- **THEN** the data file and the other photos are saved
- **AND** the command names the missing photo and exits with an error
- **AND** the next run downloads that photo

### Requirement: Restore into an empty database

The restore command SHALL put all rows and photos of a copy back, with the same ids, and only into an empty database.

#### Scenario: Restore after losing everything

- **WHEN** the user restores a data file into an empty database
- **THEN** every row is the same as in the copy, and the photos are uploaded
- **AND** a newly saved outfit gets a new id that no restored outfit has

#### Scenario: The database has data

- **WHEN** any of the three tables has a row
- **THEN** the command refuses and changes nothing

#### Scenario: The photos are not next to the data file

- **WHEN** the copy has outfits, but there is no `outfits/` folder next to the data file
- **THEN** the command refuses and changes nothing

### Requirement: Back up every day by itself

After the user installs the schedule once, the Mac SHALL run the backup every day at 21:00, and show a message on the screen when
the backup fails or is not complete.

#### Scenario: The daily run works

- **WHEN** it is 21:00 and the Mac is awake
- **THEN** a new data file is saved and no message shows

#### Scenario: The daily run fails

- **WHEN** the backup fails 3 times, one minute apart
- **THEN** one message on the screen says that the backup failed and names the log file
