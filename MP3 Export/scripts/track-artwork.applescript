-- Exportiert das Cover eines einzelnen Titels einer Playlist.
-- Aufruf: osascript track-artwork.applescript <PlaylistPersistentID> <TrackPersistentID> <Zieldatei>
-- Ausgabe: "1" wenn ein Cover geschrieben wurde, sonst "0".
on run argv
	set plId to item 1 of argv
	set tId to item 2 of argv
	set outPath to item 3 of argv
	tell application "Music"
		set pl to (first playlist whose persistent ID is plId)
		set t to (first track of pl whose persistent ID is tId)
		if (count of artworks of t) is 0 then return "0"
		set d to raw data of artwork 1 of t
	end tell
	set fh to open for access (POSIX file outPath) with write permission
	try
		set eof fh to 0
		write d to fh
		close access fh
	on error
		close access fh
		return "0"
	end try
	return "1"
end run
