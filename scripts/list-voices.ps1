Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $synth.GetInstalledVoices()
$result = $voices | ForEach-Object {
    $info = $_.VoiceInfo
    [PSCustomObject]@{
        Name = $info.Name
        Culture = $info.Culture.Name
        Gender = $info.Gender.ToString()
        Age = $info.Age.ToString()
        Description = $info.Description
    }
}
$synth.Dispose()
$result | ConvertTo-Json -Depth 3
