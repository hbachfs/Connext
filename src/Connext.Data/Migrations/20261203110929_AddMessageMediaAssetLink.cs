using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Connext.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddMessageMediaAssetLink : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "MediaAssetId",
                table: "Messages",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Messages_MediaAssetId",
                table: "Messages",
                column: "MediaAssetId",
                unique: true,
                filter: "[MediaAssetId] IS NOT NULL");

            migrationBuilder.AddForeignKey(
                name: "FK_Messages_MediaAssets_MediaAssetId",
                table: "Messages",
                column: "MediaAssetId",
                principalTable: "MediaAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Messages_MediaAssets_MediaAssetId",
                table: "Messages");

            migrationBuilder.DropIndex(
                name: "IX_Messages_MediaAssetId",
                table: "Messages");

            migrationBuilder.DropColumn(
                name: "MediaAssetId",
                table: "Messages");
        }
    }
}
