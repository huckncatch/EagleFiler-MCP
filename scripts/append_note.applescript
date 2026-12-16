use framework "Foundation"
use framework "AppKit"
use scripting additions

on toJSON(nsObj)
    set jsonData to current application's NSJSONSerialization's dataWithJSONObject:nsObj options:0 |error|:(missing value)
    return (current application's NSString's alloc()'s initWithData:jsonData encoding:(current application's NSUTF8StringEncoding)) as text
end toJSON
on okResp(d)
    set r to current application's NSMutableDictionary's new()
    r's setValue:true forKey:"ok"
    r's setValue:d forKey:"data"
    return my toJSON(r)
end okResp
on errResp(msg)
    set r to current application's NSMutableDictionary's new()
    r's setValue:false forKey:"ok"
    r's setValue:msg forKey:"error"
    return my toJSON(r)
end errResp
on findLib(libPath)
    -- Collect file aliases inside tell (POSIX path coercion fails inside tell application block)
    set libFiles to {}
    tell application "EagleFiler"
        set libCount to count of library documents
        repeat with i from 1 to libCount
            set end of libFiles to (file of library document i)
        end repeat
    end tell
    -- Compare POSIX paths outside tell block
    repeat with i from 1 to count of libFiles
        set libPathRaw to POSIX path of (item i of libFiles)
        set normalPath to ((current application's NSString's stringWithString:libPathRaw)'s stringByStandardizingPath()) as text
        if normalPath is libPath then
            tell application "EagleFiler"
                return library document i
            end tell
        end if
    end repeat
    return missing value
end findLib

on run argv
    -- argv[1]: library path, argv[2]: record GUID, argv[3]: text to append
    set libPath to item 1 of argv
    set recGUID to item 2 of argv
    set addText to item 3 of argv

    set theLib to my findLib(libPath)
    if theLib is missing value then return my errResp("library not open: " & libPath)

    tell application "EagleFiler"
        try
            set theRec to first library record of theLib whose guid is recGUID
        on error
            return my errResp("record not found: " & recGUID)
        end try
        set hadNote to has note of theRec
        if not hadNote then
            try
                set note text of theRec to addText
            on error errMsg
                return my errResp("Failed to set note: " & errMsg)
            end try
            set newText to note text of theRec
        else
            set noteAlias to note file of theRec
            set oldRTF to note RTF of theRec
        end if
    end tell

    if hadNote then
        -- An RTFD note can hold attachments, which note RTF leaves out: writing it back would drop them
        if (POSIX path of noteAlias) ends with ".rtfd" or (POSIX path of noteAlias) ends with ".rtfd/" then
            return my errResp("note has attachments (RTFD); append it in EagleFiler")
        end if
        set rtfData to (current application's NSString's stringWithString:oldRTF)'s dataUsingEncoding:(current application's NSUTF8StringEncoding)
        set {attr, docAttrs} to current application's NSMutableAttributedString's alloc()'s initWithRTF:rtfData documentAttributes:(reference)
        if attr is missing value then return my errResp("could not read the note's RTF")
        set oldLen to attr's |length|()
        set sep to ""
        if oldLen > 0 then
            set lastChar to (attr's |string|()'s substringFromIndex:(oldLen - 1)) as text
            if lastChar is not in {linefeed, return} then set sep to linefeed
        end if
        -- New text takes the attributes of the note's last character (font, size)
        if oldLen > 0 then
            set attrs to attr's attributesAtIndex:(oldLen - 1) effectiveRange:(missing value)
        else
            set attrs to current application's NSDictionary's dictionary()
        end if
        set addition to current application's NSAttributedString's alloc()'s initWithString:(sep & addText) attributes:attrs
        attr's appendAttributedString:addition
        set outData to attr's RTFFromRange:{0, attr's |length|()} documentAttributes:docAttrs
        set newRTF to (current application's NSString's alloc()'s initWithData:outData encoding:(current application's NSUTF8StringEncoding)) as text
        tell application "EagleFiler"
            try
                set note RTF of theRec to newRTF
            on error errMsg
                return my errResp("Failed to set note: " & errMsg)
            end try
            set newText to note text of theRec
        end tell
    end if

    set d to current application's NSMutableDictionary's new()
    d's setValue:recGUID forKey:"guid"
    d's setValue:newText forKey:"note"
    return my okResp(d)
end run
