-- Exportiert Cover-Bilder von Titeln einer Playlist der Musik-App.
-- Aufruf: osascript export-artwork.applescript <PlaylistPersistentID> <Zielordner> <IDs,kommagetrennt|first>
-- "first": nur das erste vorhandene Cover der Playlist als <Zielordner>/<PlaylistID>.jpg speichern.
on run argv
	set plId to item 1 of argv
	set outDir to item 2 of argv
	set wanted to item 3 of argv
	set written to 0
	tell application "Music"
		set pl to (first playlist whose persistent ID is plId)
		set trackList to tracks of pl
	end tell
	repeat with t in trackList
		try
			tell application "Music"
				set tid to persistent ID of t
				set artCount to count of artworks of t
			end tell
			if wanted is "first" then
				set targetName to plId
				set doIt to (artCount > 0)
			else
				set targetName to tid
				set doIt to (artCount > 0 and wanted contains tid)
			end if
			if doIt then
				tell application "Music" to set d to raw data of artwork 1 of t
				set fh to open for access (POSIX file (outDir & "/" & targetName & ".jpg")) with write permission
				set eof fh to 0
				write d to fh
				close access fh
				set written to written + 1
				if wanted is "first" then return written
			end if
		on error
			try
				close access fh
			end try
		end try
	end repeat
	return written
end run
