use strict;
use warnings;
use v5.32;

use File::Temp qw(tempdir);
use FindBin;
use JSON::PP qw(decode_json);
use MIME::Base64 qw(decode_base64);
use Test::More;

BEGIN {
    package File::Tail;

    sub new {
        my $class = shift;
        return bless {}, $class;
    }

    $INC{'File/Tail.pm'} = __FILE__;
}

my $tmpdir = tempdir(CLEANUP => 1);
my $forensic_log = "$tmpdir/overlong.jsonl";
$ENV{V2_WATCHDOG_FORENSIC_LOG} = $forensic_log;

do "$FindBin::Bin/log_watchdog.pl" or die $@ || $!;

main::process_line("normal line", "app.log");
ok(!-e $forensic_log, "normal lines do not create forensic records");

my $line = "X" x 8300;
main::process_line($line, "app.log");

open(my $fh, '<', $forensic_log) or die "open $forensic_log: $!";
my @records = <$fh>;
close($fh);

is(scalar @records, 1, "one overlong line creates one forensic record");

my $record = decode_json($records[0]);
is($record->{source_file}, "app.log", "records source file");
is($record->{original_length}, length($line), "records original length");
is($record->{max_line_length}, 8192, "records watchdog max line length");
is($record->{preview_length}, 512, "records truncated preview length");
ok($record->{preview_truncated}, "marks preview as truncated");
is(decode_base64($record->{line_base64}), $line, "preserves full line payload");

done_testing();
